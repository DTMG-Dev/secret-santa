import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  ApiErrorBody,
  EventInfo,
  EventOptions,
  Participant,
  ParticipantInput,
  ParticipantView,
  ResultRow,
  Rule,
  RuleType,
} from './models';

/** Thin typed wrapper over the REST API. All calls send the session cookie. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private opts = { withCredentials: true };

  private get<T>(url: string) {
    return firstValueFrom(this.http.get<T>(url, this.opts));
  }
  private send<T>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: unknown) {
    return firstValueFrom(this.http.request<T>(method, url, { ...this.opts, body }));
  }

  // Participant (public)
  participantView(token: string) {
    return this.get<ParticipantView>(`/api/s/${encodeURIComponent(token)}`);
  }
  participantReveal(token: string) {
    return this.send<ParticipantView>('POST', `/api/s/${encodeURIComponent(token)}/reveal`);
  }

  // Auth
  login(username: string, password: string) {
    return this.send<{ username: string }>('POST', '/api/auth/login', { username, password });
  }
  logout() {
    return this.send<void>('POST', '/api/auth/logout');
  }
  me() {
    return this.get<{ username: string }>('/api/auth/me');
  }

  // Event
  event() {
    return this.get<EventInfo>('/api/admin/event');
  }
  updateEvent(patch: Partial<Pick<EventInfo, 'name' | 'budget' | 'exchangeDate' | 'message'>>) {
    return this.send<EventInfo>('PUT', '/api/admin/event', patch);
  }
  updateOptions(options: Partial<EventOptions>) {
    return this.send<EventInfo>('PUT', '/api/admin/event/options', options);
  }

  // Participants
  participants() {
    return this.get<Participant[]>('/api/admin/participants');
  }
  addParticipant(p: ParticipantInput) {
    return this.send<{ added: number; skipped: string[] }>('POST', '/api/admin/participants', p);
  }
  bulkAdd(format: 'lines' | 'csv', text: string) {
    return this.send<{ added: number; skipped: string[] }>('POST', '/api/admin/participants/bulk', { format, text });
  }
  updateParticipant(id: string, patch: Partial<ParticipantInput>) {
    return this.send<ParticipantInput>('PATCH', `/api/admin/participants/${id}`, patch);
  }
  removeParticipant(id: string) {
    return this.send<void>('DELETE', `/api/admin/participants/${id}`);
  }
  regenerateLink(id: string) {
    return this.send<{ link: string }>('POST', `/api/admin/participants/${id}/regenerate-link`);
  }
  linksCsv() {
    return firstValueFrom(this.http.get('/api/admin/links.csv', { ...this.opts, responseType: 'text' }));
  }

  // Rules
  rules() {
    return this.get<Rule[]>('/api/admin/rules');
  }
  addRule(rule: { type: RuleType; giver: string; receiver: string; twoWay: boolean }) {
    return this.send<Rule>('POST', '/api/admin/rules', rule);
  }
  removeRule(id: string) {
    return this.send<void>('DELETE', `/api/admin/rules/${id}`);
  }

  // Draw
  draw() {
    return this.send<{ count: number; drawnAt: string; event: EventInfo }>('POST', '/api/admin/draw');
  }
  lock() {
    return this.send<EventInfo>('POST', '/api/admin/draw/lock');
  }
  unlock() {
    return this.send<EventInfo>('POST', '/api/admin/draw/unlock', { confirm: 'UNLOCK' });
  }
  results() {
    return this.get<ResultRow[]>('/api/admin/results');
  }
}

/** Turn an HttpErrorResponse into a message plus optional bullet list. */
export function describeError(err: unknown): { message: string; items: string[] } {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as ApiErrorBody | null;
    if (err.status === 0) return { message: 'Cannot reach the server. Check your connection.', items: [] };
    if (body && typeof body === 'object' && 'error' in body) {
      const d = body.details;
      let items: string[] = [];
      if (Array.isArray(d)) items = d.map((x) => `${x.path ? x.path + ': ' : ''}${x.message}`);
      else if (d) items = [...(d.conflicts ?? []), ...(d.errors ?? [])];
      return { message: body.error, items };
    }
    if (err.status === 429) return { message: 'Too many requests. Please wait a moment and try again.', items: [] };
  }
  return { message: 'Something went wrong. Please try again.', items: [] };
}
