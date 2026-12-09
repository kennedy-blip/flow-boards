/** Optional peer-to-peer data channels. The Go API only relays signaling frames. */
export class WebRTCMesh {
  constructor({ signalingUrl, onMessage, onStatus = () => {}, onPeerOpen = () => {}, getBoardId = () => '' } = {}) {
    this.id = `peer_${Math.random().toString(36).slice(2, 10)}`
    this.signalingUrl = signalingUrl
    this.onMessage = onMessage
    this.onStatus = onStatus
    this.onPeerOpen = onPeerOpen
    this.getBoardId = getBoardId
    this.socket = null
    this.peers = new Map()
  }

  async connect() {
    if (!this.signalingUrl) throw new Error('A signaling URL is required for remote WebRTC collaboration')
    this.socket = new WebSocket(this.signalingUrl)
    this.socket.onopen = () => { this.onStatus('connected'); this.send({ type: 'join' }) }
    this.socket.onclose = () => this.onStatus('disconnected')
    this.socket.onmessage = (event) => {
      try { this.signal(JSON.parse(event.data)) } catch { /* ignore malformed signaling frames */ }
    }
  }

  signal(message) {
    if (!message || message.boardId !== this.getBoardId()) return
    if (message.type === 'join' && message.from !== this.id && this.id < message.from) this.offer(message.from).catch(() => {})
    if (message.type === 'offer' && message.target === this.id) this.answer(message).catch(() => {})
    if (message.type === 'answer' && message.target === this.id) this.peers.get(message.from)?.setRemoteDescription(message.description).catch(() => {})
    if (message.type === 'ice' && message.target === this.id) this.peers.get(message.from)?.addIceCandidate(message.candidate).catch(() => {})
  }

  send(message) {
    if (this.socket?.readyState !== WebSocket.OPEN) return
    this.socket.send(JSON.stringify({ ...message, from: this.id, boardId: this.getBoardId() }))
  }

  async offer(peerId) {
    const connection = this.createPeer(peerId, true)
    const description = await connection.createOffer()
    await connection.setLocalDescription(description)
    this.send({ type: 'offer', target: peerId, description })
  }

  async answer(message) {
    const connection = this.createPeer(message.from, false)
    await connection.setRemoteDescription(message.description)
    const description = await connection.createAnswer()
    await connection.setLocalDescription(description)
    this.send({ type: 'answer', target: message.from, description })
  }

  createPeer(peerId, initiator) {
    const connection = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] })
    connection._channels = []
    connection.onicecandidate = (event) => { if (event.candidate) this.send({ type: 'ice', target: peerId, candidate: event.candidate.toJSON() }) }
    connection.ondatachannel = (event) => this.bindChannel(event.channel, peerId)
    if (initiator) this.bindChannel(connection.createDataChannel('flow-boards-crdt'), peerId)
    this.peers.set(peerId, connection)
    return connection
  }

  bindChannel(channel, peerId) {
    const connection = this.peers.get(peerId)
    if (connection && !connection._channels.includes(channel)) connection._channels.push(channel)
    channel.onopen = () => { this.onStatus(`peer:${peerId}`); this.onPeerOpen(peerId) }
    channel.onmessage = (event) => { try { this.onMessage(JSON.parse(event.data)) } catch { /* ignore malformed peer frames */ } }
    channel.peerId = peerId
  }

  broadcast(message) {
    for (const connection of this.peers.values()) {
      const channel = [...connection._channels ?? []].find((entry) => entry.readyState === 'open')
      channel?.send(JSON.stringify(message))
    }
  }

  close() {
    this.socket?.close()
    for (const connection of this.peers.values()) connection.close()
    this.peers.clear()
  }
}
