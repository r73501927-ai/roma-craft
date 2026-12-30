// Thin wrapper around Socket.IO, loaded only when you play online.
import { SERVER_URL } from './config.js';

export class Net {
  async connect(handlers) {
    if (this.socket?.connected) return;
    const onPages = location.hostname.endsWith('github.io');
    if (!SERVER_URL && onPages) throw new Error('Add your Render address to config.js first.');
    const { io } = await import('socket.io-client');
    this.socket?.disconnect();
    this.socket = io(SERVER_URL || location.origin, { timeout: 60000 });
    for (const [name, fn] of Object.entries(handlers)) this.socket.on(name, fn);
    await new Promise((resolve, reject) => {
      this.socket.once('connect', resolve);
      this.socket.once('connect_error', () => {
        this.socket.disconnect();
        reject(new Error('Cannot reach the server. A free Render server can take a minute to wake; try again.'));
      });
    });
  }
  get id() { return this.socket?.id; }
  send(name, data) { this.socket?.emit(name, data); }
  state(data) { if (this.socket?.connected) this.socket.volatile.emit('state', data); }
  event(data) { this.send('event', data); }
}
