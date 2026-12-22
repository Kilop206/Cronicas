import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';

export interface SheetInvalidation { eventId: string; type: string; characterId: string; revision: number | null; }

// Per-editor connection; no shared session/game state. Reconnection always asks the API for current state.
export class SheetUpdates {
  private connection?: HubConnection;
  private stopped = false;
  private retry?: ReturnType<typeof setTimeout>;
  private seen = new Set<string>();

  watch(id: string, invalidate: (event: SheetInvalidation | null) => void, unavailable: () => void, revoked?: () => void) {
    this.stopped = false;
    const connection = new HubConnectionBuilder().withUrl('/api/hubs/sheets', { withCredentials: true })
      .withAutomaticReconnect().configureLogging(LogLevel.Error).build();
    this.connection = connection;
    connection.on('SheetAccessRevoked', () => { this.stop(); revoked?.(); });
    connection.on('SheetInvalidated', (event: SheetInvalidation) => {
      if (event.characterId !== id || this.seen.has(event.eventId)) return;
      this.seen.add(event.eventId);
      if (this.seen.size > 200) this.seen.delete(this.seen.values().next().value!);
      invalidate(event);
    });
    const subscribe = async () => {
      await connection.invoke('Subscribe', id);
      if (!this.stopped) invalidate(null);
    };
    connection.onreconnecting(unavailable);
    const scheduleRetry = () => { if (!this.stopped) { clearTimeout(this.retry); this.retry = setTimeout(() => void start(), 15000); } };
    connection.onreconnected(() => { void subscribe().catch(async () => { unavailable(); await connection.stop(); scheduleRetry(); }); });
    let starting = false;
    const start = async () => {
      if (this.stopped || starting || connection.state !== HubConnectionState.Disconnected) return;
      starting = true;
      try { await connection.start(); if (this.stopped) { await connection.stop(); return; } await subscribe(); }
      catch { if (!this.stopped) { unavailable(); await connection.stop(); scheduleRetry(); } }
      finally { starting = false; }
    };
    connection.onclose(() => { if (!this.stopped) { unavailable(); scheduleRetry(); } });
    void start();
  }

  stop() { this.stopped = true; clearTimeout(this.retry); void this.connection?.stop(); this.connection = undefined; this.seen.clear(); }
}

export class ScreenUpdates {
  private readonly connection = new HubConnectionBuilder().withUrl('/api/hubs/sheets', { withCredentials: true })
    .withAutomaticReconnect().configureLogging(LogLevel.Error).build();
  private stopped = false;

  async start(campaignId: string, change: (type?: string) => void, state: (connected: boolean) => void, revoked: () => void) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const seen = new Set<string>();
    const subscribe = async () => {
      await this.connection.invoke('SubscribeScreen', campaignId);
      if (!this.stopped) { state(true); change(); }
    };
    const connect = async () => {
      if (this.stopped || this.connection.state !== HubConnectionState.Disconnected) return;
      try { await this.connection.start(); await subscribe(); }
      catch { state(false); if (!this.stopped) { await this.connection.stop(); retry(); } }
    };
    const retry = () => { clearTimeout(timer); if (!this.stopped) timer = setTimeout(() => void connect(), 15000); };
    this.connection.on('ScreenInvalidated', (event: { eventId: string; type: string }) => {
      if (seen.has(event.eventId)) return;
      seen.add(event.eventId);
      if (seen.size > 200) seen.delete(seen.values().next().value!);
      change(event.type);
    });
    this.connection.on('ScreenAccessRevoked', () => { this.stop(); state(false); revoked(); });
    this.connection.onreconnecting(() => state(false));
    this.connection.onreconnected(() => { void subscribe().catch(() => this.connection.stop()); });
    this.connection.onclose(() => { state(false); retry(); });
    await connect();
  }

  stop() { this.stopped = true; void this.connection.stop(); }
}
