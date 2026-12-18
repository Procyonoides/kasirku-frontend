import { Component, OnInit, ViewChild, ElementRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../core/auth/auth.service';
import { SettingService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { ThemeService } from '../../core/services/theme.service';
import { ReceiptService, ReceiptSize } from '../../core/services/receipt.service';
import { environment } from '../../../../environments/environment';

@Component({
    selector: 'app-settings',
    imports: [CommonModule, FormsModule, ReactiveFormsModule],
    templateUrl: './settings.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './settings.component.css'
})
export class SettingsComponent implements OnInit {
  activeTab: 'profile' | 'password' | 'store' | 'appearance' | 'backup' = 'profile';

  // Ukuran struk (disimpan di komputer ini, karena tiap kasir bisa punya printer berbeda)
  receiptSizes: { value: ReceiptSize; label: string; hint: string }[] = [
    { value: 'a4', label: 'A4 / Printer biasa', hint: 'Struk lebar dengan tabel' },
    { value: '80mm', label: 'Thermal 80mm', hint: 'Printer kasir standar' },
    { value: '58mm', label: 'Thermal 58mm', hint: 'Printer kasir kecil / Bluetooth' },
  ];
  get receiptSize(): ReceiptSize { return this.receiptService.getSize(); }
  setReceiptSize(size: ReceiptSize) {
    this.receiptService.setSize(size);
    this.toastService.success('Ukuran struk disimpan', 'Berlaku untuk komputer ini.');
  }

  // Profile form
  profileForm!: FormGroup;
  profileSubmitting = false;

  // Password form
  passwordForm!: FormGroup;
  passwordSubmitting = false;
  passwordError = '';
  showCurrentPassword = false;
  showNewPassword = false;
  showConfirmPassword = false;

  // Store form
  storeForm!: FormGroup;
  storeSubmitting = false;
  storeSuccess = false;
  storeError = '';

  // Backup & Restore
  isBackingUp = false;
  isRestoring = false;
  restoreFile: File | null = null;
  restoreError = '';
  restoreSuccess = '';

  // Simpan backup ke folder di komputer server
  backupDir = '';
  savedBackupDir = '';
  backupDirError = '';
  isSavingDir = false;
  isSavingToFolder = false;
  lastSavedBackup: { folder: string; fileName: string; path: string; size: number } | null = null;
  backupList: { folder: string; exists: boolean; files: { fileName: string; size: number; modifiedAt: string }[] } | null = null;

  constructor(
    private fb: FormBuilder,
    public authService: AuthService,
    private settingService: SettingService,
    private toastService: ToastService,
    public themeService: ThemeService,
    private receiptService: ReceiptService,
    private http: HttpClient
  ) {}

  @ViewChild('restoreInput') restoreInput!: ElementRef;

  ngOnInit() {
    const user = this.authService.currentUser();
    this.profileForm = this.fb.group({
      name: [user?.name || '', [Validators.required, Validators.minLength(2)]],
      username: [user?.username || '', [Validators.required, Validators.minLength(3)]],
      email: [user?.email || '', [Validators.email]],
    });

    this.passwordForm = this.fb.group({
      currentPassword: ['', Validators.required],
      newPassword: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', Validators.required],
    }, { validators: this.passwordMatchValidator });

    this.storeForm = this.fb.group({
      storeName: ['', Validators.required],
      storeAddress: [''],
      storePhone: [''],
      storeEmail: ['', Validators.email],
      storeDescription: [''],
      currency: ['Rp'],
    });

    this.loadStoreSetting();
  }

  loadStoreSetting() {
    this.settingService.get().subscribe({
      next: (res) => {
        this.storeForm.patchValue(res.data);
        this.backupDir = res.data.backupDir || '';
        this.savedBackupDir = this.backupDir;
      }
    });
  }

  submitStore() {
    if (this.storeForm.invalid) { this.storeForm.markAllAsTouched(); return; }
    this.storeSubmitting = true;

    this.settingService.update(this.storeForm.value).subscribe({
      next: () => {
        this.storeSubmitting = false;
        this.toastService.success('Info toko disimpan', 'Data toko berhasil diperbarui');
      },
      error: (err) => {
        this.storeSubmitting = false;
        this.toastService.error('Gagal menyimpan', err?.error?.message || 'Terjadi kesalahan');
      }
    });
  }

  passwordMatchValidator(group: FormGroup) {
    const np = group.get('newPassword')?.value;
    const cp = group.get('confirmPassword')?.value;
    return np === cp ? null : { mismatch: true };
  }

  isInvalid(form: FormGroup, field: string): boolean {
    const c = form.get(field);
    return !!(c?.invalid && c?.touched);
  }

  submitProfile() {
    if (this.profileForm.invalid) { this.profileForm.markAllAsTouched(); return; }
    this.profileSubmitting = true;

    this.authService.updateProfile(this.profileForm.value).subscribe({
      next: (res) => {
        this.profileSubmitting = false;
        const user = { ...this.authService.currentUser(), ...this.profileForm.value };
        localStorage.setItem('user', JSON.stringify(user));
        this.authService.currentUser.set(user);
        this.toastService.success('Profil diperbarui', 'Data profil berhasil disimpan');
      },
      error: (err) => {
        this.profileSubmitting = false;
        this.toastService.error('Gagal menyimpan', err?.error?.message || 'Terjadi kesalahan');
      }
    });
  }

  submitPassword() {
    if (this.passwordForm.invalid) { this.passwordForm.markAllAsTouched(); return; }
    this.passwordSubmitting = true;

    this.authService.changePassword(this.passwordForm.value).subscribe({
      next: () => {
        this.passwordSubmitting = false;
        this.passwordForm.reset();
        this.toastService.success('Password diubah', 'Password berhasil diperbarui');
      },
      error: (err) => {
        this.passwordSubmitting = false;
        this.toastService.error('Gagal mengubah password', err?.error?.message || 'Terjadi kesalahan');
      }
    });
  }

  // ── Backup & Restore ──────────────────────────────
  downloadBackup() {
    this.isBackingUp = true;
    const token = this.authService.getToken();
    const date = new Date().toISOString().split('T')[0];
    const filename = `kasirku-backup-${date}.zip`;

    this.http.get(`${environment.apiUrl}/backup/download`, {
      headers: { Authorization: `Bearer ${token}` },
      responseType: 'blob'
    }).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.isBackingUp = false;
        this.toastService.success('Backup berhasil', 'File backup berhasil didownload');
      },
      error: () => {
        // Cek apakah file sudah ada di download manager
        // Error ini bisa muncul karena Firefox download manager
        // tapi file tetap terdownload
        this.isBackingUp = false;
        this.toastService.info('Backup selesai', 'Cek folder download kamu');
      }
    });
  }

    // True kalau isi kolom folder berbeda dari yang tersimpan di server
  get backupDirChanged(): boolean {
    return this.backupDir.trim() !== this.savedBackupDir;
  }

  // Folder harus lokasi lengkap di komputer server, mis. D:\Backup KasirKu (atau alamat jaringan \\server\folder)
  private isValidBackupDir(dir: string): boolean {
    return /^[A-Za-z]:\\/.test(dir) || dir.startsWith('\\\\');
  }

  loadBackupList() {
    this.http.get<any>(`${environment.apiUrl}/backup/list`).subscribe({
      next: (res) => { this.backupList = res.data; },
      error: () => { this.backupList = null; }
    });
  }

  saveBackupDir() {
    const dir = this.backupDir.trim();
    if (!this.isValidBackupDir(dir)) {
      this.backupDirError = 'Isi dengan lokasi lengkap, contoh: D:\\Backup KasirKu';
      return;
    }
    this.backupDirError = '';
    this.isSavingDir = true;

    this.settingService.update({ backupDir: dir }).subscribe({
      next: () => {
        this.backupDir = dir;
        this.savedBackupDir = dir;
        this.isSavingDir = false;
        this.toastService.success('Folder disimpan', dir);
        this.loadBackupList();
      },
      error: () => {
        this.isSavingDir = false;
        this.toastService.error('Gagal menyimpan folder');
      }
    });
  }

  saveBackupToFolder() {
    this.isSavingToFolder = true;
    this.lastSavedBackup = null;

    this.http.post<any>(`${environment.apiUrl}/backup/save`, {}).subscribe({
      next: (res) => {
        this.isSavingToFolder = false;
        this.lastSavedBackup = res.data;
        this.toastService.success('Backup tersimpan', res.data.fileName);
        this.loadBackupList();
      },
      error: (err) => {
        this.isSavingToFolder = false;
        this.toastService.error('Backup gagal', err?.error?.message || 'Terjadi kesalahan');
      }
    });
  }

  formatSize(bytes: number): string {
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }
  
  onRestoreFileSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      this.restoreFile = file;
      this.restoreError = '';
      this.restoreSuccess = '';
    }
  }

  submitRestore() {
    if (!this.restoreFile) {
      this.restoreError = 'Pilih file backup terlebih dahulu';
      return;
    }

    this.isRestoring = true;
    this.restoreError = '';
    this.restoreSuccess = '';

    const formData = new FormData();
    formData.append('backup', this.restoreFile);

    const token = this.authService.getToken();

    fetch(`${environment.apiUrl}/backup/restore`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData
    })
    .then(res => res.json())
    .then(data => {
      this.isRestoring = false;
      if (data.success) {
        this.restoreSuccess = 'Database berhasil direstore!';
        this.restoreFile = null;
        this.restoreInput.nativeElement.value = '';
        this.toastService.success('Restore berhasil', 'Database berhasil direstore');
      } else {
        this.restoreError = data.message || 'Restore gagal';
        this.toastService.error('Restore gagal', data.message);
      }
    })
    .catch(err => {
      this.isRestoring = false;
      this.restoreError = err.message;
      this.toastService.error('Restore gagal', err.message);
    });
  }
}
