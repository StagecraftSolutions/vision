import type { Options, start } from "./bridge.mjs";
export function folder(platform?: string, env?: Record<string, string | undefined>, home?: string): string;
export function site(x: unknown): string;
export function load(dir: string): { origins: string[]; artnetStart: number };
export interface Autostart { get(): Promise<{ on: boolean; mine: boolean }>; set(on: boolean): Promise<void> }
export function autostart(o?: { platform?: string; env?: Record<string, string | undefined>; home?: string; exe?: string; registry?: (args: string[]) => Promise<string> }): Autostart;
export function loose(exe: string): boolean;
export function serve(o?: Options & { dir?: string; exe?: string; packed?: boolean; auto?: Autostart; version?: string; quit?: () => void }): ReturnType<typeof start>;
export function run(args: string[]): Promise<void>;
