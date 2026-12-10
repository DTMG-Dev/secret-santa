import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { ApiService, SantaUser, errorMessage } from '../../core/api.service';
import { Holly } from '../../decor/holly';

@Component({
  selector: 'app-admin-page',
  imports: [FormsModule, Holly],
  templateUrl: './admin-page.html',
  styleUrl: './admin-page.scss',
})
export class AdminPage implements OnInit {
  private api = inject(ApiService);
  private router = inject(Router);

  protected name = '';
  protected email = '';
  protected saving = signal(false);
  protected formError = signal('');
  protected added = signal('');

  protected users = signal<SantaUser[]>([]);
  protected loading = signal(true);
  protected listError = signal('');
  protected copied = signal<string | null>(null);
  protected refreshing = signal(false);
  /** Rows whose giftee the admin chose to show; everything else stays masked. */
  protected shown = signal<ReadonlySet<string>>(new Set());
  protected revealedCount = computed(() => this.users().filter((u) => u.santaKey).length);
  private copyTimer?: ReturnType<typeof setTimeout>;

  ngOnInit() {
    void this.load();
  }

  async load() {
    this.listError.set('');
    try {
      this.users.set(await this.api.users());
    } catch (e) {
      if (!(await this.handleAuth(e))) this.listError.set(errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  toggleShown(id: string) {
    this.shown.update((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async refresh() {
    this.refreshing.set(true);
    try {
      await this.load();
    } finally {
      this.refreshing.set(false);
    }
  }

  async add(form: NgForm) {
    if (this.saving()) return;
    this.saving.set(true);
    this.formError.set('');
    this.added.set('');
    try {
      const u = await this.api.addUser(this.name.trim(), this.email.trim());
      this.added.set(`${u.name} was added.`);
      form.resetForm();
      this.name = '';
      this.email = '';
      await this.load();
      document.getElementById('name')?.focus();
    } catch (e) {
      if (!(await this.handleAuth(e))) this.formError.set(errorMessage(e));
    } finally {
      this.saving.set(false);
    }
  }

  /** Personal link that opens the gift automatically. */
  linkFor(id: string) {
    return `${location.origin}/reveal/${id}`;
  }

  async copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for browsers without async clipboard permission.
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    this.copied.set(key);
    clearTimeout(this.copyTimer);
    this.copyTimer = setTimeout(() => this.copied.set(null), 1800);
  }

  async signOut() {
    try {
      await this.api.logout();
    } finally {
      await this.router.navigateByUrl('/');
    }
  }

  /** On 401 (session expired) send the admin to the login page. */
  private async handleAuth(e: unknown): Promise<boolean> {
    if (e instanceof HttpErrorResponse && e.status === 401) {
      await this.router.navigateByUrl('/login');
      return true;
    }
    return false;
  }
}
