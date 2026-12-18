import { Injectable, signal } from '@angular/core';

type Theme = 'light' | 'dark';

/**
 * Tema terang/gelap. Atribut di <html> sudah dipasang lebih awal oleh skrip kecil di index.html
 * (supaya tidak berkedip putih saat dimuat); service ini dibuat saat aplikasi start
 * (provideAppInitializer di app.config.ts) agar tema selalu terpasang di halaman mana pun.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  isDark = signal<boolean>(false);

  constructor() {
    this.apply(localStorage.getItem('theme') === 'dark' ? 'dark' : 'light');
  }

  toggle() {
    const next: Theme = this.isDark() ? 'light' : 'dark';
    localStorage.setItem('theme', next);
    this.apply(next);
  }

  private apply(theme: Theme) {
    this.isDark.set(theme === 'dark');
    // data-theme untuk aturan KasirKu sendiri, data-bs-theme untuk mode gelap bawaan Bootstrap
    // (form, tab, dropdown, tombol tutup, dll. ikut gelap tanpa override manual).
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-bs-theme', theme);
  }
}
