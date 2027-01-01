package main

import (
	"bufio"
	"crypto/rand"
	"crypto/sha1"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"math"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"time"
)

const (
	wsGUID         = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
	maxPayloadSize = 512
	maxPeers       = 500
	idleTimeout    = 28 * time.Second
	tickInterval   = 100 * time.Millisecond
)

type PlayerState struct {
	ID       string  `json:"id"`
	Name     string  `json:"nm"`
	Color    int     `json:"c"`
	X        float64 `json:"x"`
	Y        float64 `json:"y"`
	Z        float64 `json:"z"`
	Yaw      float64 `json:"yaw"`
	VX       float64 `json:"vx"`
	VY       float64 `json:"vy"`
	VZ       float64 `json:"vz"`
	Speed    float64 `json:"sp"`
	Flags    int     `json:"f"`
	LastSeen time.Time `json:"-"`
}

type ClientMsg struct {
	Type  string  `json:"t"`
	X     float64 `json:"x"`
	Y     float64 `json:"y"`
	Z     float64 `json:"z"`
	Yaw   float64 `json:"yaw"`
	VX    float64 `json:"vx"`
	VY    float64 `json:"vy"`
	VZ    float64 `json:"vz"`
	Speed float64 `json:"sp"`
	Flags int     `json:"f"`
	Color int     `json:"c"`
}

type Client struct {
	id         string
	conn       net.Conn
	rw         *bufio.ReadWriter
	sendCh     chan []byte
	closeOnce  sync.Once
	closed     chan struct{}
	state      PlayerState
	msgWindow  time.Time
	msgCount   int
}

type Hub struct {
	mu        sync.RWMutex
	clients   map[string]*Client
	startTime time.Time
	origins   []string
	nextColor int
}

func NewHub(originsCSV string) *Hub {
	var list []string
	for _, s := range strings.Split(originsCSV, ",") {
		s = strings.TrimSpace(s)
		if s != "" {
			list = append(list, s)
		}
	}
	return &Hub{
		clients:   make(map[string]*Client),
		startTime: time.Now(),
		origins:   list,
	}
}

func (h *Hub) allowOrigin(origin string) bool {
	if origin == "" || len(h.origins) == 0 {
		return true
	}
	for _, o := range h.origins {
		if o == "*" || strings.EqualFold(origin, o) {
			return true
		}
		if strings.HasSuffix(o, "*") && strings.HasPrefix(strings.ToLower(origin), strings.ToLower(strings.TrimSuffix(o, "*"))) {
			return true
		}
	}
	return false
}

func clampVal(v, lo, hi float64) float64 {
	if math.IsNaN(v) || math.IsInf(v, 0) {
		return 0
	}
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return math.Round(v*100) / 100
}

func randID() string {
	var b [2]byte
	_, _ = rand.Read(b[:])
	return strings.ToUpper(hex.EncodeToString(b[:]))
}

func writeWSFrame(w io.Writer, opcode byte, payload []byte) error {
	n := len(payload)
	var hdr [10]byte
	hdr[0] = 0x80 | (opcode & 0x0F)
	hLen := 2
	switch {
	case n < 126:
		hdr[1] = byte(n)
	case n < 65536:
		hdr[1] = 126
		binary.BigEndian.PutUint16(hdr[2:4], uint16(n))
		hLen = 4
	default:
		hdr[1] = 127
		binary.BigEndian.PutUint64(hdr[2:10], uint64(n))
		hLen = 10
	}
	if _, err := w.Write(hdr[:hLen]); err != nil {
		return err
	}
	if n > 0 {
		_, err := w.Write(payload)
		return err
	}
	return nil
}

func readWSFrame(r io.Reader) (byte, []byte, error) {
	var hdr [2]byte
	if _, err := io.ReadFull(r, hdr[:]); err != nil {
		return 0, nil, err
	}
	opcode := hdr[0] & 0x0F
	masked := (hdr[1] & 0x80) != 0
	pLen := int64(hdr[1] & 0x7F)
	switch pLen {
	case 126:
		var ext [2]byte
		if _, err := io.ReadFull(r, ext[:]); err != nil {
			return 0, nil, err
		}
		pLen = int64(binary.BigEndian.Uint16(ext[:]))
	case 127:
		var ext [8]byte
		if _, err := io.ReadFull(r, ext[:]); err != nil {
			return 0, nil, err
		}
		pLen = int64(binary.BigEndian.Uint64(ext[:]))
	}
	if pLen < 0 || pLen > maxPayloadSize {
		return 0, nil, errors.New("payload too large")
	}
	var maskKey [4]byte
	if masked {
		if _, err := io.ReadFull(r, maskKey[:]); err != nil {
			return 0, nil, err
		}
	}
	payload := make([]byte, pLen)
	if pLen > 0 {
		if _, err := io.ReadFull(r, payload); err != nil {
			return 0, nil, err
		}
		if masked {
			for i := range payload {
				payload[i] ^= maskKey[i%4]
			}
		}
	}
	return opcode, payload, nil
}

func (c *Client) close() {
	c.closeOnce.Do(func() {
		close(c.closed)
		_ = c.conn.Close()
	})
}

func (c *Client) enqueue(data []byte) {
	select {
	case c.sendCh <- data:
	default:
		// Drop stale frame if client is congested to protect room tick latency
	}
}

func (h *Hub) runBroadcastLoop(stopCh <-chan struct{}) {
	ticker := time.NewTicker(tickInterval)
	defer ticker.Stop()
	for {
		select {
		case <-stopCh:
			return
		case now := <-ticker.C:
			h.broadcastTick(now)
		}
	}
}

func (h *Hub) broadcastTick(now time.Time) {
	h.mu.Lock()
	var stale []*Client
	peers := make([]PlayerState, 0, len(h.clients))
	for id, c := range h.clients {
		if now.Sub(c.state.LastSeen) > idleTimeout {
			stale = append(stale, c)
			delete(h.clients, id)
			continue
		}
		peers = append(peers, c.state)
	}
	targets := make([]*Client, 0, len(h.clients))
	for _, c := range h.clients {
		targets = append(targets, c)
	}
	h.mu.Unlock()

	for _, c := range stale {
		c.close()
	}
	if len(targets) == 0 {
		return
	}
	msg, err := json.Marshal(map[string]any{
		"t": "u",
		"n": len(peers),
		"p": peers,
	})
	if err != nil {
		return
	}
	for _, c := range targets {
		c.enqueue(msg)
	}
}

func (h *Hub) handleWS(w http.ResponseWriter, r *http.Request) {
	if !h.allowOrigin(r.Header.Get("Origin")) {
		http.Error(w, "forbidden origin", http.StatusForbidden)
		return
	}
	if !strings.EqualFold(r.Header.Get("Upgrade"), "websocket") {
		http.Error(w, "websocket required", http.StatusUpgradeRequired)
		return
	}
	wsKey := strings.TrimSpace(r.Header.Get("Sec-WebSocket-Key"))
	if wsKey == "" {
		http.Error(w, "missing Sec-WebSocket-Key", http.StatusBadRequest)
		return
	}

	h.mu.RLock()
	currCount := len(h.clients)
	h.mu.RUnlock()
	if currCount >= maxPeers {
		http.Error(w, "world full", http.StatusServiceUnavailable)
		return
	}

	hj, ok := w.(http.Hijacker)
	if !ok {
		http.Error(w, "hijack unsupported", http.StatusInternalServerError)
		return
	}
	conn, rw, err := hj.Hijack()
	if err != nil {
		return
	}

	sum := sha1.Sum([]byte(wsKey + wsGUID))
	accept := base64.StdEncoding.EncodeToString(sum[:])
	resp := "HTTP/1.1 101 Switching Protocols\r\n" +
		"Upgrade: websocket\r\n" +
		"Connection: Upgrade\r\n" +
		"Sec-WebSocket-Accept: " + accept + "\r\n\r\n"
	if _, err := rw.WriteString(resp); err != nil {
		_ = conn.Close()
		return
	}
	if err := rw.Flush(); err != nil {
		_ = conn.Close()
		return
	}

	h.mu.Lock()
	id := randID()
	for _, exists := h.clients[id]; exists; _, exists = h.clients[id] {
		id = randID()
	}
	col := h.nextColor % 8
	h.nextColor++
	angle := float64(col) * 0.785
	now := time.Now()
	client := &Client{
		id:        id,
		conn:      conn,
		rw:        rw,
		sendCh:    make(chan []byte, 16),
		closed:    make(chan struct{}),
		msgWindow: now,
		state: PlayerState{
			ID:       id,
			Name:     "旅人#" + id,
			Color:    col,
			X:        math.Round(math.Cos(angle)*3.5*100) / 100,
			Y:        2.5,
			Z:        math.Round((33.5+math.Sin(angle)*2.5)*100) / 100,
			Yaw:      3.14,
			Flags:    1,
			LastSeen: now,
		},
	}
	h.clients[id] = client
	snapshot := make([]PlayerState, 0, len(h.clients))
	others := make([]*Client, 0, len(h.clients))
	for pid, peer := range h.clients {
		snapshot = append(snapshot, peer.state)
		if pid != id {
			others = append(others, peer)
		}
	}
	h.mu.Unlock()

	welcome, _ := json.Marshal(map[string]any{
		"t":  "w",
		"id": id,
		"nm": client.state.Name,
		"c":  col,
		"n":  len(snapshot),
		"p":  snapshot,
	})
	client.enqueue(welcome)

	joinMsg, _ := json.Marshal(map[string]any{
		"t":  "j",
		"id": id,
		"nm": client.state.Name,
		"c":  col,
		"n":  len(snapshot),
	})
	for _, peer := range others {
		peer.enqueue(joinMsg)
	}

	// Writer goroutine
	go func() {
		defer client.close()
		for {
			select {
			case <-client.closed:
				return
			case data := <-client.sendCh:
				_ = conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
				if err := writeWSFrame(conn, 0x1, data); err != nil {
					return
				}
			}
		}
	}()

	// Reader loop
	defer func() {
		client.close()
		h.mu.Lock()
		delete(h.clients, id)
		remaining := len(h.clients)
		targets := make([]*Client, 0, remaining)
		for _, peer := range h.clients {
			targets = append(targets, peer)
		}
		h.mu.Unlock()

		leaveMsg, _ := json.Marshal(map[string]any{"t": "l", "id": id, "n": remaining})
		for _, peer := range targets {
			peer.enqueue(leaveMsg)
		}
	}()

	for {
		_ = conn.SetReadDeadline(time.Now().Add(idleTimeout))
		opcode, payload, err := readWSFrame(rw)
		if err != nil {
			return
		}
		switch opcode {
		case 0x8: // Close
			return
		case 0x9: // Ping
			_ = conn.SetWriteDeadline(time.Now().Add(3 * time.Second))
			_ = writeWSFrame(conn, 0xA, payload)
		case 0x1: // Text frame
			now := time.Now()
			if now.Sub(client.msgWindow) > time.Second {
				client.msgWindow = now
				client.msgCount = 0
			}
			client.msgCount++
			if client.msgCount > 25 {
				continue // Rate limit excess packets safely
			}
			var cm ClientMsg
			if err := json.Unmarshal(payload, &cm); err != nil {
				continue
			}
			if cm.Type == "s" || cm.Type == "p" {
				h.mu.Lock()
				if cRef, ok := h.clients[id]; ok {
					cRef.state.LastSeen = now
					if cm.Type == "s" {
						cRef.state.X = clampVal(cm.X, -1160, 1160)
						cRef.state.Y = clampVal(cm.Y, -10, 720)
						cRef.state.Z = clampVal(cm.Z, -1160, 1160)
						cRef.state.Yaw = clampVal(cm.Yaw, -6.3, 6.3)
						cRef.state.VX = clampVal(cm.VX, -60, 60)
						cRef.state.VY = clampVal(cm.VY, -60, 60)
						cRef.state.VZ = clampVal(cm.VZ, -60, 60)
						cRef.state.Speed = clampVal(cm.Speed, 0, 60)
						cRef.state.Flags = cm.Flags & 0x3F
					}
				}
				h.mu.Unlock()
			}
		}
	}
}

func (h *Hub) handleHealth(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Access-Control-Allow-Origin", "*")
	h.mu.RLock()
	online := len(h.clients)
	h.mu.RUnlock()
	_ = json.NewEncoder(w).Encode(map[string]any{
		"ok":        true,
		"online":    online,
		"uptimeSec": int(time.Since(h.startTime).Seconds()),
	})
}

func main() {
	addr := flag.String("addr", ":8786", "listen address (e.g. :8786 or 127.0.0.1:8786)")
	origins := flag.String("origins", "https://www.royalchen.com,https://royalchen.com,http://127.0.0.1:*,http://localhost:*", "allowed Origin list (comma-separated)")
	flag.Parse()

	hub := NewHub(*origins)
	stopCh := make(chan struct{})
	go hub.runBroadcastLoop(stopCh)

	mux := http.NewServeMux()
	mux.HandleFunc("/blog", hub.handleWS)
	mux.HandleFunc("/blog/", hub.handleWS)
	mux.HandleFunc("/ws", hub.handleWS)
	mux.HandleFunc("/blog/health", hub.handleHealth)
	mux.HandleFunc("/health", hub.handleHealth)

	srv := &http.Server{
		Addr:              *addr,
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}

	go func() {
		sigCh := make(chan os.Signal, 1)
		signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
		<-sigCh
		close(stopCh)
		_ = srv.Close()
	}()

	log.Printf("[world-sync] listening on %s (origins=%s)", *addr, *origins)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		fmt.Fprintf(os.Stderr, "server error: %v\n", err)
		os.Exit(1)
	}
}
