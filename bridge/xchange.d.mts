export interface Commit { id: string; name: string; comment: string; size: number; at: number; own: boolean; station?: string }
/** Zustand, wie ihn der Vermittler an Vision meldet */
export interface State { group: string; url: string; note: string; /** neue Gruppe oder Adresse, die eine Station vorschlägt */ move: string; groups: string[]; stations: { id: string; name: string; provider: string; ok: boolean }[]; commits: Commit[] }
export function pack(body: unknown, type?: 0 | 1): Buffer;
export function reader(got: (type: 0 | 1, data: any) => void): (b: Buffer) => boolean;
export function dns(questions: string[][], answers: unknown[]): Buffer;
export function undns(b: Buffer): { q: { name: string[]; type: number }[]; a: { name: string[]; type: number; ttl: number }[] } | null;
export class Exchange {
  constructor(changed: () => void, o?: { log?: (t: string) => void; mdns?: { port?: number; nets?: string[] } });
  me: { id: string; name: string }; state: State; browse(): void; stop(): Promise<void>; leave(): Promise<void>;
  join(o: { group?: string; url?: string; id?: string; name?: string }): Promise<void>; share(data: Buffer, name: string, comment: string): string; fetch(id: string): Promise<Buffer>;
}
