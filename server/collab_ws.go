package main

import (
	"bufio"
	"crypto/sha1"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

type wsClient struct {
	id      string
	boardID string
	conn    net.Conn
	mu      sync.Mutex
}

func (server *Server) collab(w http.ResponseWriter, r *http.Request) {
	if !strings.EqualFold(r.Header.Get("Upgrade"), "websocket") || !strings.Contains(strings.ToLower(r.Header.Get("Connection")), "upgrade") {
		writeJSON(w, http.StatusUpgradeRequired, map[string]string{"error": "WebSocket upgrade required"})
		return
	}
	hijacker, ok := w.(http.Hijacker)
	if !ok {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "WebSocket hijacking unavailable on this runtime"})
		return
	}
	connection, readWriter, err := hijacker.Hijack()
	if err != nil {
		return
	}
	key := r.Header.Get("Sec-WebSocket-Key")
	hash := sha1.Sum([]byte(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"))
	_, _ = fmt.Fprintf(readWriter, "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n", base64.StdEncoding.EncodeToString(hash[:]))
	_ = readWriter.Flush()
	client := &wsClient{id: fmt.Sprintf("peer_%d", time.Now().UnixNano()), conn: connection}
	server.mu.Lock()
	server.clients[client] = true
	server.mu.Unlock()
	defer func() {
		server.mu.Lock()
		delete(server.clients, client)
		server.mu.Unlock()
		_ = connection.Close()
	}()
	for {
		opcode, payload, err := readWSFrame(readWriter.Reader)
		if err != nil {
			return
		}
		if opcode == 8 { return }
		if opcode == 9 {
			client.mu.Lock()
			_ = client.conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
			_ = writeWSFrameOpcode(client.conn, 0x8a, payload)
			client.mu.Unlock()
			continue
		}
		if opcode != 1 { continue }
		if client.boardID == "" {
			var hello struct { Type string `json:"type"`; BoardID string `json:"boardId"` }
			if json.Unmarshal(payload, &hello) != nil || hello.Type != "join" { continue }
			server.mu.Lock()
			client.boardID = hello.BoardID
			server.mu.Unlock()
			server.broadcastWS(payload, client)
			continue
		}
		server.broadcastWS(payload, client)
	}
}

func readWSFrame(reader *bufio.Reader) (byte, []byte, error) {
	header := make([]byte, 2)
	if _, err := io.ReadFull(reader, header); err != nil {
		return 0, nil, err
	}
	opcode := header[0] & 0x0f
	masked := header[1]&0x80 != 0
	length := uint64(header[1] & 0x7f)
	if length == 126 {
		extended := make([]byte, 2)
		if _, err := io.ReadFull(reader, extended); err != nil { return 0, nil, err }
		length = uint64(binary.BigEndian.Uint16(extended))
	} else if length == 127 {
		extended := make([]byte, 8)
		if _, err := io.ReadFull(reader, extended); err != nil { return 0, nil, err }
		length = binary.BigEndian.Uint64(extended)
	}
	if length > 8<<20 {
		return 0, nil, fmt.Errorf("frame too large")
	}
	var mask [4]byte
	if masked {
		if _, err := io.ReadFull(reader, mask[:]); err != nil { return 0, nil, err }
	}
	payload := make([]byte, int(length))
	if _, err := io.ReadFull(reader, payload); err != nil { return 0, nil, err }
	if masked {
		for index := range payload { payload[index] ^= mask[index%4] }
	}
	if opcode == 8 { return 8, nil, io.EOF }
	if opcode == 9 { return 9, payload, nil }
	if opcode != 1 { return opcode, nil, nil }
	return opcode, payload, nil
}

func (server *Server) broadcastWS(payload []byte, sender *wsClient) {
	if len(payload) == 0 { return }
	server.mu.RLock()
	clients := make([]*wsClient, 0, len(server.clients))
	for client := range server.clients { if client != sender && client.boardID == sender.boardID { clients = append(clients, client) } }
	server.mu.RUnlock()
	for _, client := range clients {
		client.mu.Lock()
		_ = client.conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
		_ = writeWSFrame(client.conn, payload)
		client.mu.Unlock()
	}
}

func writeWSFrame(connection net.Conn, payload []byte) error {
	return writeWSFrameOpcode(connection, 0x81, payload)
}

func writeWSFrameOpcode(connection net.Conn, opcode byte, payload []byte) error {
	header := []byte{opcode}
	switch {
	case len(payload) < 126:
		header = append(header, byte(len(payload)))
	case len(payload) <= 65535:
		header = append(header, 126, 0, 0)
		binary.BigEndian.PutUint16(header[2:], uint16(len(payload)))
	default:
		header = append(header, 127, 0, 0, 0, 0, 0, 0, 0, 0)
		binary.BigEndian.PutUint64(header[2:], uint64(len(payload)))
	}
	if _, err := connection.Write(header); err != nil { return err }
	_, err := connection.Write(payload)
	return err
}
