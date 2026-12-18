import { Component, OnInit, ViewChild, ElementRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { ProductService, CategoryService, UnitService } from '../../../core/services/api.service';
import { Category, Unit } from '../../../shared/models';
import { ToastService } from '../../../core/services/toast.service';
import { imageUrl } from '../../../shared/pipes';


@Component({
    selector: 'app-product-form',
    imports: [CommonModule, ReactiveFormsModule, RouterLink],
    templateUrl: './product-form.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './product-form.component.css'
})
export class ProductFormComponent implements OnInit {
  form!: FormGroup;
  categories: Category[] = [];
  units: Unit[] = [];
  isLoading = false;
  isSubmitting = false;
  isEditMode = false;
  productId = '';
  errorMsg = '';
  imagePreview: string | null = null;
  selectedFile: File | null = null;
  isUploadingImage = false;
  imageDeleted = false;

  constructor(
    private fb: FormBuilder,
    private productService: ProductService,
    private categoryService: CategoryService,
    private unitService: UnitService,
    private router: Router,
    private route: ActivatedRoute,
    private toastService: ToastService
  ) {}

  ngOnInit() {
    this.buildForm();
    this.loadCategories();
    this.loadUnits();

    this.productId = this.route.snapshot.params['id'];
    if (this.productId) {
      this.isEditMode = true;
      this.loadProduct();
    }
  }

  buildForm() {
    this.form = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2)]],
      sku: [''],
      barcode: [''],
      category: ['', Validators.required],
      unit: ['', Validators.required],
      buyPrice: [0, [Validators.required, Validators.min(0)]],
      sellPrice: [0, [Validators.required, Validators.min(1)]],
      stock: [0, [Validators.required, Validators.min(0)]],
      minStock: [5, [Validators.required, Validators.min(0)]],
      description: ['']
    });
  }

  loadCategories() {
    this.categoryService.getAll().subscribe({
      next: (res) => { this.categories = res.data; }
    });
  }

  loadUnits() {
    this.unitService.getAll().subscribe({
      next: (res) => { this.units = res.data; }
    });
  }

  loadProduct() {
    this.isLoading = true;
    this.imageDeleted = false;
    this.productService.getById(this.productId).subscribe({
      next: (res) => {
        const p = res.data;
        this.form.patchValue({
          name: p.name,
          sku: p.sku,
          barcode: p.barcode,
          category: p.category?._id || p.category,
          unit: p.unit?._id || p.unit,
          buyPrice: p.buyPrice,
          sellPrice: p.sellPrice,
          stock: p.stock,
          minStock: p.minStock,
          description: p.description
        });
        if (p.image) {
          this.imagePreview = imageUrl(p.image);
        }
        this.isLoading = false;
      },
      error: () => {
        this.isLoading = false;
        this.router.navigate(['/products']);
      }
    });
  }

  get profit(): number {
    const buy = this.form.get('buyPrice')?.value || 0;
    const sell = this.form.get('sellPrice')?.value || 0;
    return sell - buy;
  }

  get profitPercent(): number {
    const buy = this.form.get('buyPrice')?.value || 0;
    if (buy === 0) return 0;
    return Math.round((this.profit / buy) * 100);
  }

  async onFileSelected(event: any) {
    const original: File | undefined = event.target.files[0];
    if (!original) return;

    // Foto kamera HP bisa 2 MB+, padahal di kartu produk hanya tampil kecil.
    // Kecilkan dulu di browser supaya layar kasir cepat memuat semua foto.
    const file = await this.resizeImage(original).catch(() => original);

    this.selectedFile = file;
    const reader = new FileReader();
    reader.onload = (e: any) => {
      this.imagePreview = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  // Perkecil gambar ke sisi terpanjang maksimal 800px, simpan sebagai WebP (atau JPEG kalau browser tidak mendukung)
  private async resizeImage(file: File, maxSize = 800, quality = 0.82): Promise<File> {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#ffffff'; // latar putih untuk PNG transparan kalau jatuh ke JPEG
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const toBlob = (type: string) => new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality));
    let blob = await toBlob('image/webp');
    let ext = 'webp';
    if (!blob || blob.type !== 'image/webp') { blob = await toBlob('image/jpeg'); ext = 'jpg'; }
    if (!blob || blob.size >= file.size) return file; // hasil tidak lebih kecil: pakai file asli

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'produk';
    return new File([blob], `${baseName}.${ext}`, { type: blob.type });
  }

  removeImage() {
    this.imagePreview = null;
    this.selectedFile = null;
    this.imageDeleted = true;
  }

  onSubmit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.errorMsg = '';

    const action = this.isEditMode
      ? this.productService.update(this.productId, this.form.value)
      : this.productService.create(this.form.value);

    action.subscribe({
      next: (res) => {
        const productId = this.isEditMode ? this.productId : res.data._id;

        if (this.imageDeleted && !this.selectedFile) {
          this.productService.deleteImage(productId).subscribe({
            next: () => {
              this.toastService.success(
                this.isEditMode ? 'Produk diperbarui' : 'Produk ditambahkan',
                'Data produk berhasil disimpan'
              );
              this.router.navigate(['/products']);
            }
          });
        } else if (this.selectedFile) {
          this.productService.uploadImage(productId, this.selectedFile).subscribe({
            next: () => {
              this.toastService.success(
                this.isEditMode ? 'Produk diperbarui' : 'Produk ditambahkan',
                'Data produk berhasil disimpan'
              );
              this.router.navigate(['/products']);
            },
            error: () => {
              this.toastService.warning('Produk disimpan', 'Tapi foto gagal diupload');
              this.router.navigate(['/products']);
            }
          });
        } else {
          this.toastService.success(
            this.isEditMode ? 'Produk diperbarui' : 'Produk ditambahkan',
            'Data produk berhasil disimpan'
          );
          this.router.navigate(['/products']);
        }
      },
      error: (err) => {
        this.errorMsg = err?.error?.message || 'Terjadi kesalahan';
        this.isSubmitting = false;
        this.toastService.error('Gagal menyimpan', this.errorMsg);
      }
    });
  }

  isInvalid(field: string): boolean {
    const c = this.form.get(field);
    return !!(c?.invalid && c?.touched);
  }

  onFocusNumber(field: string) {
    const control = this.form.get(field);
    if (control?.value === 0 || control?.value === null) {
      control.setValue(null);
    }
  }

  onBlurNumber(field: string) {
    const control = this.form.get(field);
    if (control?.value === null || control?.value === '') {
      control.setValue(0);
    }
  }
}
