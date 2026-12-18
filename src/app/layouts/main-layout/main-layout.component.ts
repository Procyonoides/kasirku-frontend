import { Component, OnInit, OnDestroy, signal, ChangeDetectionStrategy, NgZone, ViewChild, ElementRef, inject } from '@angular/core';
import { Router, RouterOutlet, RouterLink, RouterLinkActive, NavigationEnd } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { CommonModule, DatePipe } from '@angular/common';
import { AuthService } from '../../core/auth/auth.service';
import { ToastComponent } from '../../shared/components/toast/toast.component';
import { ProductService } from '../../core/services/api.service';
import { ClickOutsideDirective } from '../../shared/directives/click-outside.directive';

@Component({
    selector: 'app-main-layout',
    imports: [CommonModule, DatePipe, RouterOutlet, RouterLink, RouterLinkActive, ToastComponent, ClickOutsideDirective],
    templateUrl: './main-layout.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './main-layout.component.css'
})
export class MainLayoutComponent implements OnInit, OnDestroy {
  isSidebarOpen = signal(true);

  // Layar kecil (tablet/HP): sidebar otomatis mengecil, dan saat dibuka tampil melayang di atas konten
  private smallScreenQuery = window.matchMedia('(max-width: 991.98px)');
  isSmallScreen = signal(this.smallScreenQuery.matches);
  private routerSub?: Subscription;
  private onScreenChange = (e: MediaQueryListEvent) => {
    this.isSmallScreen.set(e.matches);
    this.isSidebarOpen.set(!e.matches);
  };
  today = new Date();
  now = new Date();
  lowStockProducts: any[] = [];
  showStockNotif = false;
  private clockInterval: any;
  private lowStockInterval: any;
  private zone = inject(NgZone);
  @ViewChild('clockEl') clockEl?: ElementRef<HTMLElement>;

  menuItems: { path: string; icon: string; label: string; roles: string[] }[] = [
    { path: '/dashboard', icon: 'bi-speedometer2', label: 'Dashboard', roles: ['owner', 'admin', 'kasir'] },
    { path: '/pos', icon: 'bi-cart3', label: 'Kasir (POS)', roles: ['owner', 'admin', 'kasir'] },
    { path: '/products', icon: 'bi-box-seam', label: 'Produk', roles: ['owner', 'admin'] },
    { path: '/customers', icon: 'bi-people', label: 'Pelanggan', roles: ['owner', 'admin'] },
    { path: '/transactions', icon: 'bi-receipt', label: 'Transaksi', roles: ['owner', 'admin'] },
    { path: '/finance', icon: 'bi-wallet2', label: 'Keuangan', roles: ['owner'] },
    { path: '/reports', icon: 'bi-bar-chart-line', label: 'Laporan', roles: ['owner', 'admin'] },
    { path: '/users', icon: 'bi-people-fill', label: 'Users', roles: ['owner'] },
    { path: '/settings', icon: 'bi-gear', label: 'Pengaturan', roles: ['owner', 'admin', 'kasir'] },
  ];

  constructor(public authService: AuthService, public router: Router, private productService: ProductService) {}

  canAccess(roles: string[]): boolean {
    return this.authService.hasRole(...roles);
  }

  toggleSidebar() {
    this.isSidebarOpen.update(v => !v);
  }

  logout() {
    this.authService.logout();
  }

  ngOnInit() {
    if (this.isSmallScreen()) this.isSidebarOpen.set(false);
    this.smallScreenQuery.addEventListener('change', this.onScreenChange);
    // Di layar kecil, sidebar ditutup lagi setelah pindah halaman
    this.routerSub = this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      if (this.isSmallScreen()) this.isSidebarOpen.set(false);
    });

    this.loadLowStock();
    // Stok menipis cukup dicek tiap 2 menit, dan dilewati saat tab tidak sedang dilihat
    this.lowStockInterval = setInterval(() => {
      if (!document.hidden) this.loadLowStock();
    }, 2 * 60 * 1000);

    // Jam berjalan: diperbarui langsung di DOM di luar Angular zone.
    // Kalau lewat binding biasa, setiap detik seluruh aplikasi (termasuk layar kasir) ikut dicek ulang.
    this.zone.runOutsideAngular(() => {
      this.clockInterval = setInterval(() => {
        const now = new Date();
        if (this.clockEl) this.clockEl.nativeElement.textContent = this.formatTime(now);
        // Ganti hari (lewat tengah malam): perbarui tanggal lewat Angular
        if (now.toDateString() !== this.today.toDateString()) {
          this.zone.run(() => { this.today = now; });
        }
      }, 1000);
    });
  }

  formatTime(d: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  ngOnDestroy() {
    this.smallScreenQuery.removeEventListener('change', this.onScreenChange);
    this.routerSub?.unsubscribe();
    if (this.clockInterval) clearInterval(this.clockInterval);
    if (this.lowStockInterval) clearInterval(this.lowStockInterval);
  }

  loadLowStock() {
    this.productService.getLowStock().subscribe({
      next: (res) => { this.lowStockProducts = res.data; }
    });
  }

  toggleStockNotif() {
    this.showStockNotif = !this.showStockNotif;
  }
}