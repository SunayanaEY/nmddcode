import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { GrievanceService, extractBackendErrorMessage } from '../../services/grievance.service';
import { GrievanceAttachment, GrievanceCategoryItem } from '../../models/grievance.model';
import { ActionModalComponent, ModalConfig } from '../action-modal/action-modal.component';
import { BreadcrumbComponent, BreadcrumbItem } from '../../../../components/breadcrumb/breadcrumb.component';
import { AuthService } from '../../../../services/auth.service';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-raise-grievance',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    ActionModalComponent,
    BreadcrumbComponent,
    TranslateModule,
  ],
  templateUrl: './raise-grievance.component.html',
  styleUrls: ['./raise-grievance.component.css'],
})
export class RaiseGrievanceComponent implements OnInit {
  breadcrumbItems: BreadcrumbItem[] = [];
  grievanceForm!: FormGroup;
  uploadedFiles: GrievanceAttachment[] = [];
  uploadingCount: number = 0;
  isDragging: boolean = false;
  isSubmitting: boolean = false;

  get isAdmin(): boolean {
    return this.authService.getUserRole() === 1;
  }

  // Action Modal State
  isModalOpen: boolean = false;
  modalConfig: ModalConfig = {
    title: 'Confirm Grievance Submission',
    subtitle: 'Are you sure you want to submit this grievance to the support team?',
    type: 'confirm',
    confirmText: 'Submit Grievance',
    cancelText: 'Review Form',
    iconClass: 'fa-solid fa-paper-plane',
  };

  categoryObjects: GrievanceCategoryItem[] = [];
  categories: string[] = [];

  constructor(
    private fb: FormBuilder,
    private grievanceService: GrievanceService,
    private authService: AuthService,
    private translate: TranslateService,
    private router: Router
  ) {}

  ngOnInit(): void {
    const user = this.authService.getUser();
    const roleId = Number(user?.role || 0);
    const dashboardUrl = roleId === 5 || roleId === 6 ? '/admin/dashboard' : '/admin/role-dashboard';

    this.breadcrumbItems = [
      { label: 'Dashboard', url: dashboardUrl },
      { label: 'My Grievances', url: '/admin/my-grievances' },
      { label: 'Raise Grievance' },
    ];

    const roleNameMap: Record<number, string> = {
      1: 'Center Admin',
      3: 'Institute Head',
      4: 'Training Manager',
      5: 'State Head',
      6: 'Organization Head',
    };

    const username = user?.username || '-';
    const rawRoleLabel = user?.roleName || roleNameMap[roleId] || '-';
    const roleLabel = rawRoleLabel !== '-' ? this.translate.instant(rawRoleLabel) : '-';
    const email = user?.email || '-';

    this.grievanceForm = this.fb.group({
      category: ['', Validators.required],
      subject: ['', [Validators.required, Validators.maxLength(150)]],
      description: ['', [Validators.required, Validators.maxLength(3000)]],
      username: [{ value: username, disabled: true }],
      roleLabel: [{ value: roleLabel, disabled: true }],
      email: [{ value: email, disabled: true }],
    });

    this.grievanceService.getCategoryObjects().subscribe({
      next: (cats) => {
        if (cats && cats.length > 0) {
          this.categoryObjects = cats;
          this.categories = cats.map((c) => c.name);
        }
      },
      error: (err) => {
        console.error('[RaiseGrievanceComponent] Category API error:', err);
        this.modalConfig = {
          title: 'Failed to Load Categories',
          message: extractBackendErrorMessage(err),
          type: 'failure',
          iconClass: 'fa-solid fa-circle-xmark',
          confirmText: 'OK',
          hideCancelBtn: true,
        };
        this.isModalOpen = true;
      },
    });
  }

  get f() {
    return this.grievanceForm.controls;
  }

  get subjectLength(): number {
    return this.grievanceForm.get('subject')?.value?.length || 0;
  }

  get descriptionLength(): number {
    return this.grievanceForm.get('description')?.value?.length || 0;
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragging = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragging = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragging = false;
    if (event.dataTransfer?.files) {
      this.handleFiles(event.dataTransfer.files);
    }
  }

  onFileSelected(event: any): void {
    if (event.target.files) {
      this.handleFiles(event.target.files);
      event.target.value = '';
    }
  }

  private handleFiles(fileList: FileList): void {
    if (this.uploadedFiles.length + this.uploadingCount >= 5) {
      this.modalConfig = {
        title: 'Validation Error',
        subtitle: 'Maximum 5 files allowed per grievance.',
        type: 'validation',
        iconClass: 'fa-solid fa-paperclip',
        confirmText: 'OK',
        hideCancelBtn: true,
      };
      this.isModalOpen = true;
      return;
    }

    const remainingSlots = 5 - (this.uploadedFiles.length + this.uploadingCount);
    const filesToProcess = Array.from(fileList).slice(0, remainingSlots);

    if (fileList.length > remainingSlots) {
      this.modalConfig = {
        title: 'File Limit Reached',
        subtitle: this.translate.instant('Only {{count}} more file(s) can be added (maximum 5 files per grievance).', {
          count: remainingSlots,
        }),
        type: 'validation',
        iconClass: 'fa-solid fa-paperclip',
        confirmText: 'OK',
        hideCancelBtn: true,
      };
      this.isModalOpen = true;
    }

    filesToProcess.forEach((file) => {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const allowedExts = ['pdf', 'png', 'jpg', 'jpeg', 'docx', 'xls', 'xlsx'];
      if (!allowedExts.includes(ext)) {
        this.modalConfig = {
          title: 'Validation Error',
          subtitle: this.translate.instant(
            'File "{{name}}" has an unsupported format. Allowed: PDF, PNG, JPG, JPEG, DOCX, XLS, XLSX.',
            { name: file.name }
          ),
          type: 'validation',
          iconClass: 'fa-solid fa-file-circle-xmark',
          confirmText: 'OK',
          hideCancelBtn: true,
        };
        this.isModalOpen = true;
        return;
      }

      if (file.size > 10 * 1024 * 1024) {
        this.modalConfig = {
          title: 'Validation Error',
          subtitle: this.translate.instant('File "{{name}}" exceeds 10 MB limit.', {
            name: file.name,
          }),
          type: 'validation',
          iconClass: 'fa-solid fa-file-circle-xmark',
          confirmText: 'OK',
          hideCancelBtn: true,
        };
        this.isModalOpen = true;
        return;
      }

      this.uploadingCount++;
      this.grievanceService.uploadAttachment(file).subscribe({
        next: (res) => {
          this.uploadingCount = Math.max(0, this.uploadingCount - 1);
          if (this.uploadedFiles.length < 5) {
            this.uploadedFiles.push(res.attachment);
          }
        },
        error: (err) => {
          this.uploadingCount = Math.max(0, this.uploadingCount - 1);
          console.error('Attachment upload failed:', err);
          const msg = extractBackendErrorMessage(err);
          this.modalConfig = {
            title: 'Upload Failed',
            message: msg,
            type: 'failure',
            iconClass: 'fa-solid fa-cloud-arrow-up',
            confirmText: 'OK',
            hideCancelBtn: true,
          };
          this.isModalOpen = true;
        },
      });
    });
  }

  removeFile(index: number): void {
    this.uploadedFiles.splice(index, 1);
  }

  openConfirmModal(): void {
    if (this.uploadingCount > 0) {
      this.modalConfig = {
        title: 'Uploads In Progress',
        subtitle: 'Please wait for all selected attachments to finish uploading before submitting.',
        type: 'validation',
        iconClass: 'fa-solid fa-spinner',
        confirmText: 'OK',
        hideCancelBtn: true,
      };
      this.isModalOpen = true;
      return;
    }

    if (this.grievanceForm.invalid) {
      this.grievanceForm.markAllAsTouched();
      const errs: string[] = [];
      if (this.f['category'].invalid) errs.push('Category selection is required.');
      if (this.f['subject'].invalid) errs.push('Subject is required (maximum 150 characters).');
      if (this.f['description'].invalid) errs.push('Description details are required (maximum 3000 characters).');

      this.modalConfig = {
        title: 'Validation Error',
        subtitle: 'Please complete all required fields before submitting your grievance.',
        type: 'validation',
        iconClass: 'fa-solid fa-triangle-exclamation',
        confirmText: 'Got it',
        hideCancelBtn: true,
        errors: errs,
      };
      this.isModalOpen = true;
      return;
    }

    this.modalConfig = {
      title: 'Confirm Grievance Submission',
      subtitle: 'Are you sure you want to submit this grievance to the support team?',
      type: 'confirm',
      confirmText: 'Submit Grievance',
      cancelText: 'Review Form',
      iconClass: 'fa-solid fa-paper-plane',
      hideCancelBtn: false,
    };
    this.isModalOpen = true;
  }

  onModalConfirm(): void {
    if (this.modalConfig.data?.action === 'redirect-after-success') {
      this.isModalOpen = false;
      this.router.navigate(['/admin/my-grievances']);
      return;
    }

    if (this.modalConfig.type !== 'confirm') {
      this.isModalOpen = false;
      return;
    }

    this.isModalOpen = false;
    this.isSubmitting = true;

    const val = this.grievanceForm.getRawValue();
    const categoryId = Number(val.category);
    const attachmentIds = (this.uploadedFiles || [])
      .map((f) => Number(f.id))
      .filter((id) => !isNaN(id) && id > 0);

    this.grievanceService
      .createGrievance({
        categoryId,
        subject: val.subject.trim(),
        description: val.description.trim(),
        attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
      })
      .subscribe({
        next: (res) => {
          this.isSubmitting = false;
          const createdId = res?.item?.id || '';
          const fallbackMessage = createdId
            ? this.translate.instant('Grievance ({{id}}) submitted successfully.', { id: createdId })
            : this.translate.instant('Grievance submitted successfully.');
          this.modalConfig = {
            title: 'Success',
            message: res?.message && res.message !== 'Success' ? res.message : fallbackMessage,
            type: 'success',
            iconClass: 'fa-solid fa-circle-check',
            confirmText: 'Go to My Grievances',
            hideCancelBtn: true,
            data: { action: 'redirect-after-success' },
          };
          this.isModalOpen = true;
        },
        error: (err) => {
          this.isSubmitting = false;
          console.error('Error raising grievance:', err);
          const msg = extractBackendErrorMessage(err);
          this.modalConfig = {
            title: 'Submission Failed',
            message: msg,
            type: 'failure',
            iconClass: 'fa-solid fa-circle-xmark',
            confirmText: 'Close',
            hideCancelBtn: true,
          };
          this.isModalOpen = true;
        },
      });
  }

  onCancel(): void {
    this.grievanceForm.patchValue({
      category: '',
      subject: '',
      description: '',
    });
    this.grievanceForm.markAsPristine();
    this.grievanceForm.markAsUntouched();
    this.uploadedFiles = [];
  }

  goBack(): void {
    this.router.navigate(['/admin/my-grievances']);
  }
}
