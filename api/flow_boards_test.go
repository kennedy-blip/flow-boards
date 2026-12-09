package main

import (
	"archive/zip"
	"bytes"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestHealthEndpoint(t *testing.T) {
	request := httptest.NewRequest(http.MethodGet, "/api/health", nil)
	response := httptest.NewRecorder()
	NewServer().ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("status = %d", response.Code)
	}
}

func TestBootstrapDownloadIsHonestZip(t *testing.T) {
	request := httptest.NewRequest(http.MethodGet, "/api/download/apk", nil)
	response := httptest.NewRecorder()
	NewServer().ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("status = %d", response.Code)
	}
	if response.Header().Get("X-Flow-Build-Source") != "bootstrap" {
		t.Fatalf("build source = %q", response.Header().Get("X-Flow-Build-Source"))
	}
	reader, err := zip.NewReader(bytes.NewReader(response.Body.Bytes()), int64(response.Body.Len()))
	if err != nil {
		t.Fatal(err)
	}
	if len(reader.File) != 3 {
		t.Fatalf("entries = %d, want 3", len(reader.File))
	}
}
