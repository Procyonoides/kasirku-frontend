import { Injectable } from '@angular/core';
import { SettingService } from './api.service';
import { firstValueFrom } from 'rxjs';

// Escape teks sebelum disisipkan ke HTML struk. Nama produk/pelanggan/catatan diisi pengguna,
// jadi tanpa ini nama seperti <img onerror=...> bisa menjalankan script di jendela cetak.
const esc = (value: unknown): string => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const rp = (n: unknown): string => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const methodLabel = (m: unknown): string => String(m || '').toUpperCase().replace('_', ' ');

// Ukuran struk disimpan per komputer (tiap kasir bisa punya printer berbeda)
export type ReceiptSize = 'a4' | '80mm' | '58mm';
const RECEIPT_SIZE_KEY = 'kasirku_receipt_size';

interface SummaryRow { label: string; value: string; kind?: 'total' | 'strong' | 'good'; }

@Injectable({ providedIn: 'root' })
export class ReceiptService {

  constructor(private settingService: SettingService) {}

  getSize(): ReceiptSize {
    const saved = localStorage.getItem(RECEIPT_SIZE_KEY);
    return saved === '80mm' || saved === '58mm' ? saved : 'a4';
  }

  setSize(size: ReceiptSize) {
    localStorage.setItem(RECEIPT_SIZE_KEY, size);
  }

  async printReceipt(transaction: any) {
    // Buka jendela dulu (masih dalam klik pengguna) supaya tidak diblokir popup blocker,
    // baru isi setelah info toko didapat.
    const printWindow = window.open('', '_blank', 'width=800,height=700');
    if (!printWindow) return;

    let store: any = {};
    try {
      const res = await firstValueFrom(this.settingService.get());
      store = res.data || {};
    } catch {
      // Info toko gagal dimuat: struk tetap dicetak dengan nama bawaan
    }
    const size = this.getSize();
    const rows = this.buildSummaryRows(transaction);

    const html = size === 'a4'
      ? this.buildA4(transaction, store, rows)
      : this.buildThermal(transaction, store, rows, size);

    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); }, 500);
  }

  // Baris ringkasan (dipakai oleh semua format struk)
  private buildSummaryRows(t: any): SummaryRow[] {
    const rows: SummaryRow[] = [{ label: 'Subtotal', value: rp(t.subtotal) }];
    if (t.discountTotal > 0) rows.push({ label: 'Diskon', value: '- ' + rp(t.discountTotal) });
    if (t.surcharge > 0) rows.push({ label: 'Biaya Tambahan', value: rp(t.surcharge) });
    if (t.pointsDiscount > 0) rows.push({ label: `Tukar Poin (${esc(t.pointsUsed)} poin)`, value: '- ' + rp(t.pointsDiscount) });
    if (t.tax > 0) rows.push({ label: 'Pajak', value: rp(t.tax) });
    rows.push({ label: 'TOTAL', value: rp(t.grandTotal), kind: 'total' });

    if (t.paymentMethod === 'hutang') {
      // Hutang: tampilkan uang muka (kalau ada) dan jumlah hutangnya, bukan "pembayaran" penuh
      const downPayment = t.downPayment || 0;
      const debtAmount = Math.max(0, (t.grandTotal || 0) - downPayment);
      if (downPayment > 0) {
        rows.push({ label: `Dibayar sekarang (${esc(methodLabel(t.downPaymentMethod || 'tunai'))})`, value: rp(downPayment) });
      }
      const debtLabel = t.status === 'selesai' ? 'Hutang saat transaksi' : (downPayment > 0 ? 'Sisa hutang' : 'HUTANG');
      rows.push({ label: debtLabel, value: rp(debtAmount), kind: 'strong' });
      if (t.status === 'selesai') rows.push({ label: 'Status', value: 'LUNAS', kind: 'good' });
    } else {
      rows.push({ label: `Pembayaran (${esc(methodLabel(t.paymentMethod))})`, value: rp(t.amountPaid) });
      if (t.change > 0) {
        rows.push({
          label: t.keptChange > 0 ? 'Kembalian (tidak diambil)' : 'Kembalian',
          value: rp(t.change),
          kind: 'good'
        });
      }
    }
    return rows;
  }

  private dateParts(t: any) {
    const date = new Date(t.createdAt || new Date());
    return {
      dateStr: date.toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
      shortDate: date.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' }),
      timeStr: date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    };
  }

  // ── Format A4 / printer biasa ─────────────────────────────
  private buildA4(t: any, store: any, rows: SummaryRow[]): string {
    const { dateStr, timeStr } = this.dateParts(t);
    const styles = `
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { font-family: 'Segoe UI', sans-serif; padding: 32px; background: white; color: #1e293b; }
      .receipt { max-width: 720px; margin: 0 auto; }
      .receipt-header { text-align: center; padding-bottom: 24px; border-bottom: 2px solid #e2e8f0; margin-bottom: 24px; }
      .store-name { font-size: 24px; font-weight: 700; color: #1e3a5f; }
      .store-info { font-size: 13px; color: #64748b; margin-top: 4px; line-height: 1.6; }
      .invoice-badge { display: inline-block; background: #1e3a5f; color: white; padding: 4px 16px; border-radius: 20px; font-size: 13px; font-weight: 600; margin-top: 12px; }
      .receipt-meta { display: flex; justify-content: space-between; margin-bottom: 24px; }
      .meta-group { display: flex; flex-direction: column; gap: 4px; }
      .meta-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; color: #94a3b8; }
      .meta-value { font-size: 14px; font-weight: 600; color: #1e293b; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
      thead tr { background: #1e3a5f; color: white; }
      thead th { padding: 10px 12px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; text-align: left; }
      thead th:last-child { text-align: right; }
      tbody tr:nth-child(even) { background: #f8fafc; }
      tbody td { padding: 10px 12px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
      tbody td:last-child { text-align: right; font-weight: 600; }
      .product-sku { font-size: 11px; color: #94a3b8; }
      .receipt-summary { margin-left: auto; width: 300px; }
      .summary-row { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; font-size: 13px; border-bottom: 1px solid #f1f5f9; }
      .summary-row.total { font-size: 16px; font-weight: 700; color: #1e3a5f; border-top: 2px solid #e2e8f0; border-bottom: none; padding-top: 12px; margin-top: 4px; }
      .summary-row.strong { font-weight: 700; }
      .summary-row.good { color: #16a34a; font-weight: 600; border-bottom: none; }
      .receipt-footer { text-align: center; margin-top: 32px; padding-top: 24px; border-top: 1px dashed #e2e8f0; }
      .receipt-footer p { font-size: 13px; color: #64748b; }
      .receipt-footer .thank-you { font-size: 16px; font-weight: 700; color: #1e3a5f; margin-bottom: 4px; }
      @media print {
        * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        body { padding: 16px; }
      }
    `;

    const items = (t.items || []).map((item: any) => `
      <tr>
        <td>
          <div>${esc(item.productName)}</div>
          <div class="product-sku">${esc(item.productSku)}</div>
        </td>
        <td>${esc(item.qty)}</td>
        <td>${rp(item.sellPrice)}</td>
        <td>${rp(item.subtotal)}</td>
      </tr>`).join('');

    const summary = rows.map(r =>
      `<div class="summary-row ${r.kind || ''}"><span>${r.label}</span><span>${r.value}</span></div>`).join('');

    return `<!DOCTYPE html>
      <html>
      <head>
        <title>Struk - ${esc(t.invoiceNumber)}</title>
        <style>${styles}</style>
      </head>
      <body>
        <div class="receipt">
          <div class="receipt-header">
            <div class="store-name">${esc(store.storeName || 'KasirKu')}</div>
            <div class="store-info">
              ${store.storeAddress ? esc(store.storeAddress) + '<br>' : ''}
              ${store.storePhone ? 'Telp: ' + esc(store.storePhone) : ''}
              ${store.storeEmail ? ' | ' + esc(store.storeEmail) : ''}
            </div>
            <div class="invoice-badge">${esc(t.invoiceNumber)}</div>
          </div>

          <div class="receipt-meta">
            <div class="meta-group">
              <span class="meta-label">Tanggal</span>
              <span class="meta-value">${dateStr}</span>
              <span class="meta-value">${timeStr}</span>
            </div>
            <div class="meta-group" style="text-align:right">
              <span class="meta-label">Pelanggan</span>
              <span class="meta-value">${esc(t.customerName || 'Umum')}</span>
              <span class="meta-label" style="margin-top:8px">Kasir</span>
              <span class="meta-value">${esc(t.cashier?.name || '-')}</span>
            </div>
          </div>

          <table>
            <thead><tr><th>Produk</th><th>Qty</th><th>Harga</th><th>Subtotal</th></tr></thead>
            <tbody>${items}</tbody>
          </table>

          <div class="receipt-summary">${summary}</div>

          <div class="receipt-footer">
            <p class="thank-you">Terima Kasih!</p>
            <p>${esc(store.storeDescription || 'Terima kasih telah berbelanja.')}</p>
          </div>
        </div>
      </body>
      </html>`;
  }

  // ── Format printer thermal (58mm / 80mm) ─────────────────
  // Satu kolom, hitam-putih, tanpa latar berwarna (printer thermal tidak bisa mencetak warna/blok gelap dengan rapi)
  private buildThermal(t: any, store: any, rows: SummaryRow[], size: '80mm' | '58mm'): string {
    const { shortDate, timeStr } = this.dateParts(t);
    const paper = size === '58mm' ? 58 : 80;
    const content = size === '58mm' ? 48 : 72; // lebar area cetak efektif (mm)
    const fontSize = size === '58mm' ? 10.5 : 12;

    const styles = `
      @page { size: ${paper}mm auto; margin: 0; }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { width: ${content}mm; margin: 0 auto; padding: 3mm 0; font-family: 'Courier New', Consolas, monospace;
             font-size: ${fontSize}px; line-height: 1.35; color: #000; background: #fff; }
      .center { text-align: center; }
      .store-name { font-size: ${fontSize + 3}px; font-weight: 700; }
      .muted { font-size: ${fontSize - 1}px; }
      .sep { border-top: 1px dashed #000; margin: 4px 0; }
      .row { display: flex; justify-content: space-between; gap: 6px; }
      .row span:last-child { text-align: right; white-space: nowrap; }
      .item-name { word-break: break-word; }
      .total { font-weight: 700; font-size: ${fontSize + 2}px; }
      .strong { font-weight: 700; }
      .footer { margin-top: 6px; }
    `;

    const items = (t.items || []).map((item: any) => `
      <div class="item-name">${esc(item.productName)}</div>
      <div class="row"><span>${esc(item.qty)} x ${rp(item.sellPrice)}</span><span>${rp(item.subtotal)}</span></div>`).join('');

    const summary = rows.map(r => {
      const cls = r.kind === 'total' ? 'total' : (r.kind ? 'strong' : '');
      const sepBefore = r.kind === 'total' ? '<div class="sep"></div>' : '';
      return `${sepBefore}<div class="row ${cls}"><span>${r.label}</span><span>${r.value}</span></div>`;
    }).join('');

    return `<!DOCTYPE html>
      <html>
      <head>
        <title>Struk - ${esc(t.invoiceNumber)}</title>
        <style>${styles}</style>
      </head>
      <body>
        <div class="center">
          <div class="store-name">${esc(store.storeName || 'KasirKu')}</div>
          ${store.storeAddress ? `<div class="muted">${esc(store.storeAddress)}</div>` : ''}
          ${store.storePhone ? `<div class="muted">Telp: ${esc(store.storePhone)}</div>` : ''}
        </div>
        <div class="sep"></div>
        <div class="row"><span>${esc(t.invoiceNumber)}</span></div>
        <div class="row"><span>${shortDate} ${timeStr}</span></div>
        <div class="row"><span>Kasir: ${esc(t.cashier?.name || '-')}</span></div>
        <div class="row"><span>Pelanggan: ${esc(t.customerName || 'Umum')}</span></div>
        <div class="sep"></div>
        ${items}
        <div class="sep"></div>
        ${summary}
        <div class="sep"></div>
        <div class="center footer">
          <div class="strong">Terima Kasih!</div>
          <div class="muted">${esc(store.storeDescription || 'Terima kasih telah berbelanja.')}</div>
        </div>
      </body>
      </html>`;
  }
}
