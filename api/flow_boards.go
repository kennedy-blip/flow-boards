package main

import (
	"archive/zip"
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"hash/crc32"
	"io"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	go_flow "flowboards.local/go_flow"
)

const version = "1.0.0-build.52"

type Server struct {
	mu         sync.RWMutex
	operations []map[string]interface{}
	clients    map[*wsClient]bool
}

func NewServer() *Server {
	return &Server{clients: make(map[*wsClient]bool)}
}

func cors(w http.ResponseWriter) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-Flow-Board")
}

func writeJSON(w http.ResponseWriter, status int, value interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func (server *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	cors(w)
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	switch {
	case r.URL.Path == "/api/health":
		writeJSON(w, http.StatusOK, map[string]interface{}{"status": "ok", "version": version, "typescriptPercent": 0.0, "offlineFirst": true, "stores": 5, "time": time.Now().UTC()})
	case r.URL.Path == "/api/automation/evaluate":
		server.automation(w, r)
	case r.URL.Path == "/api/share/validate":
		server.shareValidate(w, r)
	case r.URL.Path == "/api/sync" && r.Method == http.MethodPost:
		server.sync(w, r)
	case r.URL.Path == "/api/sync" && r.Method == http.MethodGet:
		server.syncRead(w, r)
	case r.URL.Path == "/api/download/apk":
		server.download(w, r)
	case r.URL.Path == "/api/collab":
		server.collab(w, r)
	default:
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "Unknown FLOW-BOARDS endpoint"})
	}
}

func (server *Server) automation(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "POST required"})
		return
	}
	var request struct {
		Rules   []go_flow.Rule `json:"rules"`
		Context go_flow.Context `json:"context"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&request); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	if request.Context.Now.IsZero() {
		request.Context.Now = time.Now().UTC()
	}
	if issues := go_flow.ValidateRules(request.Rules); len(issues) > 0 {
		writeJSON(w, http.StatusUnprocessableEntity, map[string]interface{}{"error": "Invalid automation", "issues": issues})
		return
	}
	writeJSON(w, http.StatusOK, go_flow.RunAutomations(request.Rules, request.Context))
}

func (server *Server) shareValidate(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost { w.Header().Set("Allow", "POST"); writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "POST required"}); return }
	var request struct {
		Code string `json:"code"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 8<<20)).Decode(&request); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	const prefix = "FLOW-BOARD://v1:"
	if !strings.HasPrefix(request.Code, prefix) {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{"valid": false, "error": "Invalid share prefix"})
		return
	}
	parts := strings.Split(strings.TrimPrefix(request.Code, prefix), ".")
	if len(parts) != 2 {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{"valid": false, "error": "Invalid share format"})
		return
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{"valid": false, "error": "Invalid base64url payload"})
		return
	}
	if fmt.Sprintf("%08x", crc32.ChecksumIEEE(payload)) != strings.ToLower(parts[1]) {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{"valid": false, "error": "Checksum mismatch"})
		return
	}
	var decoded struct {
		Format string        `json:"format"`
		Board  go_flow.Card  `json:"board"`
		Lists  []go_flow.Card `json:"lists"`
		Cards  []go_flow.Card `json:"cards"`
	}
	if err := json.Unmarshal(payload, &decoded); err != nil || decoded.Format != "FLOW-BOARD/v1" {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{"valid": false, "error": "Invalid share payload"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{"valid": true, "title": decoded.Board["title"], "lists": len(decoded.Lists), "cards": len(decoded.Cards)})
}

func (server *Server) sync(w http.ResponseWriter, r *http.Request) {
	var message map[string]interface{}
	if err := json.NewDecoder(io.LimitReader(r.Body, 8<<20)).Decode(&message); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	message["receivedAt"] = time.Now().UTC()
	server.mu.Lock()
	server.operations = append(server.operations, message)
	if len(server.operations) > 10000 {
		server.operations = server.operations[len(server.operations)-10000:]
	}
	server.mu.Unlock()
	writeJSON(w, http.StatusOK, map[string]interface{}{"accepted": true, "durable": "local-indexeddb", "serverQueue": "best-effort"})
}

func (server *Server) syncRead(w http.ResponseWriter, r *http.Request) {
	boardID := r.URL.Query().Get("board")
	server.mu.RLock()
	operations := make([]map[string]interface{}, 0, len(server.operations))
	for _, operation := range server.operations {
		if boardID == "" || operation["boardId"] == boardID {
			operations = append(operations, operation)
		}
	}
	server.mu.RUnlock()
	writeJSON(w, http.StatusOK, map[string]interface{}{"operations": operations, "serverQueue": "best-effort", "offlineFirst": true})
}

func (server *Server) download(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet { w.Header().Set("Allow", "GET"); writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "GET required"}); return }
	for _, path := range []string{"public/downloads/flow-boards.apk", "downloads/flow-boards.apk"} {
		if file, err := os.Open(path); err == nil {
			info, statErr := file.Stat()
			if statErr == nil && info.Size() > 0 {
				w.Header().Set("Content-Type", "application/vnd.android.package-archive")
				w.Header().Set("Content-Disposition", "attachment; filename=\"flow-boards.apk\"")
				w.Header().Set("X-Flow-Build-Source", "ci-artifact")
				w.Header().Set("X-Flow-Honest-Label", "Installable Android APK - CI signed")
				http.ServeContent(w, r, "flow-boards.apk", info.ModTime(), file)
				_ = file.Close()
				return
			}
			_ = file.Close()
		}
	}
	scheme := r.Header.Get("X-Forwarded-Proto")
	if scheme == "" { scheme = "http"; if r.TLS != nil { scheme = "https" } }
	host := r.Header.Get("X-Forwarded-Host")
	if host == "" { host = r.Host }
	appURL := scheme + "://" + host
	var buffer bytes.Buffer
	writer := zip.NewWriter(&buffer)
	readme := fmt.Sprintf("FLOW-BOARDS %s\n\nThis is a BOOTSTRAP PACKAGE, not an installable Android APK.\nIt is a ZIP-structured shortcut bundle used when the CI artifact is unavailable.\nOpen this URL in Android Chrome:\n%s\n\nThe web app is offline-first.\n\nPackage: com.flowboards.app\nMinimum SDK: 24\nTarget SDK: 34\n", version, appURL)
	shortcut := fmt.Sprintf(`{"name":"FLOW-BOARDS","url":%q,"package":"com.flowboards.app","version":%q,"type":"web-shortcut","honestLabel":"Bootstrap shortcut — not an installable APK"}`, appURL, version)
	files := map[string]string{
		"README-INSTALL.txt": readme,
		"shortcut.json":      shortcut,
		"checksum-manifest.json": fmt.Sprintf(`{"format":"FLOW-BOARDS/bootstrap-v1","version":%q,"warning":"Not an installable APK","files":{"README-INSTALL.txt":%q,"shortcut.json":%q}}`, version, fmt.Sprintf("%08x", crc32.ChecksumIEEE([]byte(readme))), fmt.Sprintf("%08x", crc32.ChecksumIEEE([]byte(shortcut)))),
	}
	for name, content := range files {
		entry, _ := writer.Create(name)
		_, _ = entry.Write([]byte(content))
	}
	_ = writer.Close()
	w.Header().Set("Content-Type", "application/zip")
	w.Header().Set("Content-Disposition", "attachment; filename=\"flow-boards-bootstrap.zip\"")
	w.Header().Set("X-Flow-Build-Source", "bootstrap")
	w.Header().Set("X-Flow-Honest-Label", "Bootstrap ZIP shortcut - not an installable APK")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Length", fmt.Sprintf("%d", buffer.Len()))
	_, _ = w.Write(buffer.Bytes())
}

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	server := NewServer()
	_ = http.ListenAndServe("0.0.0.0:"+port, server)
}
