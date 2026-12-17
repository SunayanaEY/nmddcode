import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { GrievanceService, extractBackendErrorMessage } from '../../services/grievance.service';
import { GrievanceItem, GrievanceAttachment } from '../../models/grievance.model';
import { ActionModalComponent, ModalConfig } from '../action-modal/action-modal.component';
import { BreadcrumbComponent, BreadcrumbItem } from '../../../../components/breadcrumb/breadcrumb.component';
import { AuthService } from '../../../../services/auth.service';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-grievance-details',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    ActionModalComponent,
    BreadcrumbComponent,
    TranslateModule,
  ],
  templateUrl: './grievance-details.component.html',
  styleUrls: ['./grievance-details.component.css'],
})
export class GrievanceDetailsComponent implements OnInit, OnDestroy {
  breadcrumbItems: BreadcrumbItem[] = [];
  grievance: GrievanceItem | null = null;
  notFound: boolean = false;
  isLoading: boolean = true;
  grievanceId: string = '';
  userRole: number = 0; // 1 = Center Admin, 3 = Institute Head, 4 = Training Manager, 5 = State Head, 6 = Organization Head
  isAdmin: boolean = false;
  returnStatus: string = '';
  private redirectTimer: any = null;
  private attachmentBlobUrls: string[] = [];

  // Admin Controls
  selectedStatus: string = 'Pending';
  adminRemarks: string = '';

  // Modal State
  isModalOpen: boolean = false;
  modalConfig: ModalConfig = {
    title: 'Confirm Action',
    type: 'confirm',
  };
  pendingActionType: string = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private grievanceService: GrievanceService,
    private authService: AuthService,
    private translate: TranslateService,
    private location: Location
  ) {}

  ngOnInit(): void {
    this.scrollToTop();
    this.userRole = Number(this.authService.getUserRole() || 0);
    this.isAdmin = this.userRole === 1;

    const dashboardUrl =
      this.isAdmin || this.userRole === 5 || this.userRole === 6
        ? '/admin/dashboard'
        : '/admin/role-dashboard';
    this.breadcrumbItems = [
      { label: 'Dashboard', url: dashboardUrl },
      {
        label: this.isAdmin ? 'Grievance Management' : 'My Grievances',
        url: this.isAdmin ? '/admin/all-grievances' : '/admin/my-grievances',
      },
      { label: 'Grievance Details' },
    ];

    this.route.queryParams.subscribe((qParams) => {
      if (qParams['returnStatus']) {
        this.returnStatus = qParams['returnStatus'];
      }
    });

    this.route.params.subscribe((params) => {
      this.grievanceId = params['id'] || '';
      this.loadGrievance();
    });
  }

  ngOnDestroy(): void {
    if (this.redirectTimer) {
      clearTimeout(this.redirectTimer);
      this.redirectTimer = null;
    }
    for (const blobUrl of this.attachmentBlobUrls) {
      window.URL.revokeObjectURL(blobUrl);
    }
    this.attachmentBlobUrls = [];
  }

  loadGrievance(): void {
    this.notFound = false;
    this.isLoading = true;
    this.grievanceService.getGrievanceById(this.grievanceId).subscribe({
      next: (g) => {
        this.isLoading = false;
        if (g) {
          this.grievance = g;
          this.selectedStatus = g.status;
          this.adminRemarks = g.adminRemarks || '';
          this.grievanceService.markAsRead(g.id).subscribe();
        } else {
          this.grievance = null;
          this.notFound = true;
        }
      },
      error: () => {
        this.isLoading = false;
        this.grievance = null;
        this.notFound = true;
      },
    });
  }

  copyGrievanceId(): void {
    if (this.grievance) {
      navigator.clipboard.writeText(this.grievance.id);
      this.modalConfig = {
        title: 'ID Copied',
        subtitle: this.translate.instant('Grievance ID {{id}} has been copied to clipboard.', {
          id: this.grievance.id,
        }),
        type: 'success',
        iconClass: 'fa-regular fa-copy',
        confirmText: 'OK',
        hideCancelBtn: true,
      };
      this.isModalOpen = true;
    }
  }

  get isStatusLocked(): boolean {
    return !!this.grievance && (this.grievance.status === 'Resolved' || this.grievance.status === 'Closed');
  }

  get isStatusOrRemarksChanged(): boolean {
    if (!this.grievance || this.isStatusLocked) return false;
    const initialRemarks = this.grievance.adminRemarks || '';
    const isStatusChanged = this.selectedStatus !== this.grievance.status;
    const isRemarksChanged = this.adminRemarks.trim() !== initialRemarks.trim();
    return isStatusChanged || isRemarksChanged;
  }

  saveStatusDirectly(): void {
    if (!this.grievance || !this.isAdmin || this.isStatusLocked || !this.isStatusOrRemarksChanged) return;
    this.pendingActionType = 'update-status';
    const remarks = this.adminRemarks.trim();
    const subtitle = this.grievance.submittedBy
      ? this.translate.instant('Are you sure you want to update status for {{user}} ({{id}}) to "{{status}}"?', {
          user: this.grievance.submittedBy,
          id: this.grievance.id,
          status: this.translate.instant(this.selectedStatus),
        })
      : this.translate.instant('Are you sure you want to update status of {{id}} to "{{status}}"?', {
          id: this.grievance.id,
          status: this.translate.instant(this.selectedStatus),
        });
    this.modalConfig = {
      title: 'Confirm Status Update',
      subtitle,
      message: remarks
        ? `${this.translate.instant('Admin Remarks')}: "${remarks}"`
        : this.grievance.adminRemarks
        ? this.translate.instant('Admin Remarks will be cleared.')
        : undefined,
      type: 'confirm',
      confirmText: 'Confirm & Save',
      cancelText: 'Cancel',
      iconClass: 'fa-solid fa-pen-to-square',
      data: { status: this.selectedStatus },
    };
    this.isModalOpen = true;
  }

  scrollToTop(): void {
    try {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    } catch {
      // ignore
    }
  }

  navigateToGrievanceList(): void {
    if (this.redirectTimer) {
      clearTimeout(this.redirectTimer);
      this.redirectTimer = null;
    }
    this.isModalOpen = false;
    this.scrollToTop();
    this.router.navigate(
      [this.BackRoute],
      this.returnStatus ? { queryParams: { status: this.returnStatus } } : undefined
    );
  }

  onModalCancel(): void {
    if (this.modalConfig.data?.action === 'redirect-after-success') {
      this.navigateToGrievanceList();
      return;
    }
    if (this.redirectTimer) {
      clearTimeout(this.redirectTimer);
      this.redirectTimer = null;
    }
    this.isModalOpen = false;
  }

  onModalConfirm(event: { comment?: string; data?: any }): void {
    if (this.modalConfig.data?.action === 'redirect-after-success') {
      this.navigateToGrievanceList();
      return;
    }

    if (
      this.modalConfig.type === 'success' ||
      this.modalConfig.type === 'failure' ||
      this.modalConfig.type === 'error'
    ) {
      if (this.redirectTimer) {
        clearTimeout(this.redirectTimer);
        this.redirectTimer = null;
      }
      this.isModalOpen = false;
      return;
    }

    if (!this.grievance) {
      this.isModalOpen = false;
      return;
    }

    if (this.pendingActionType === 'update-status') {
      if (this.isStatusLocked) {
        this.isModalOpen = false;
        return;
      }
      const newSt = event.data?.status || this.selectedStatus;
      const remarks = event.comment !== undefined && event.comment !== ''
        ? event.comment.trim()
        : (this.adminRemarks ? this.adminRemarks.trim() : '');
      this.grievanceService.updateGrievanceStatus(this.grievance.id, newSt, remarks).subscribe({
        next: (res) => {
          if (this.grievance) {
            this.grievance.status = (res?.item?.status || newSt) as any;
            this.selectedStatus = this.grievance.status;
            if (res?.item?.adminRemarks !== undefined) {
              this.grievance.adminRemarks = res.item.adminRemarks;
              this.adminRemarks = res.item.adminRemarks;
            } else {
              this.grievance.adminRemarks = remarks;
              this.adminRemarks = remarks;
            }
          }
          this.modalConfig = {
            title: 'Success',
            message: res?.message && res.message !== 'Success'
              ? res.message
              : this.translate.instant('Grievance status updated to "{{status}}".', {
                  status: this.translate.instant(newSt),
                }),
            type: 'success',
            iconClass: 'fa-solid fa-circle-check',
            confirmText: this.isAdmin ? 'Back to Grievance List' : 'Back to My Grievances',
            hideCancelBtn: true,
            data: { action: 'redirect-after-success' },
          };
          this.redirectTimer = setTimeout(() => {
            this.navigateToGrievanceList();
          }, 2000);
        },
        error: (err) => {
          const msg = extractBackendErrorMessage(err);
          this.modalConfig = {
            title: 'Failure',
            message: msg,
            type: 'failure',
            iconClass: 'fa-solid fa-circle-xmark',
            confirmText: 'Close',
            hideCancelBtn: true,
          };
        },
      });
    }
  }

  goBack(): void {
    this.scrollToTop();
    if (this.returnStatus) {
      this.navigateToGrievanceList();
    } else if (window.history.length > 1) {
      this.location.back();
    } else {
      this.navigateToGrievanceList();
    }
  }

  get BackRoute(): string {
    const currentUrl = this.router.url;
    if (currentUrl.includes('/all-grievances')) {
      return '/admin/all-grievances';
    }
    if (currentUrl.includes('/my-grievances')) {
      return '/admin/my-grievances';
    }
    return this.isAdmin ? '/admin/all-grievances' : '/admin/my-grievances';
  }

  getStatusBadgeClass(status: string): string {
    switch (status) {
      case 'Pending':
        return 'badge-pending';
      case 'Resolved':
        return 'badge-resolved';
      case 'Closed':
        return 'badge-closed';
      default:
        return 'badge-secondary';
    }
  }

  getFileIconClass(fileName: string): string {
    const ext = fileName ? fileName.split('.').pop()?.toLowerCase() : '';
    if (ext === 'png' || ext === 'jpg' || ext === 'jpeg') return 'att-img';
    if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') return 'att-excel';
    if (ext === 'pdf') return 'att-pdf';
    return 'att-doc';
  }

  getFileIcon(fileName: string): string {
    const ext = fileName ? fileName.split('.').pop()?.toLowerCase() : '';
    if (ext === 'png' || ext === 'jpg' || ext === 'jpeg') return 'fa-solid fa-file-image';
    if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') return 'fa-solid fa-file-excel';
    if (ext === 'pdf') return 'fa-solid fa-file-pdf';
    return 'fa-solid fa-file-lines';
  }

  viewAttachment(att: GrievanceAttachment): void {
    if (!att || !att.url || att.url === '#') return;

    this.grievanceService.fetchAttachmentBlob(att.url).subscribe({
      next: (blob) => {
        const blobUrl = window.URL.createObjectURL(blob);
        this.attachmentBlobUrls.push(blobUrl);
        const opened = window.open(blobUrl, '_blank', 'noopener,noreferrer');
        if (!opened) {
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = att.fileName || 'attachment';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        }
      },
      error: (err) => {
        this.modalConfig = {
          title: 'Attachment Unavailable',
          message: extractBackendErrorMessage(err),
          type: 'failure',
          iconClass: 'fa-solid fa-circle-xmark',
          confirmText: 'Close',
          hideCancelBtn: true,
        };
        this.isModalOpen = true;
      },
    });
  }
}
