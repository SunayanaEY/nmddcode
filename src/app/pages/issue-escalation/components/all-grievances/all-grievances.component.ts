import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { GrievanceService, extractBackendErrorMessage } from '../../services/grievance.service';
import { GrievanceItem, GrievanceSummaryStats, GrievanceCategoryItem } from '../../models/grievance.model';
import { ActionModalComponent, ModalConfig } from '../action-modal/action-modal.component';
import { PaginationComponent } from '../pagination/pagination.component';
import { BreadcrumbComponent, BreadcrumbItem } from '../../../../components/breadcrumb/breadcrumb.component';
import { AdminService } from '../../../training/services/training-admin.service';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-all-grievances',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    ActionModalComponent,
    PaginationComponent,
    BreadcrumbComponent,
    TranslateModule,
  ],
  templateUrl: './all-grievances.component.html',
  styleUrls: ['./all-grievances.component.css'],
})
export class AllGrievancesComponent implements OnInit {
  breadcrumbItems: BreadcrumbItem[] = [
    { label: 'Dashboard', url: '/admin/dashboard' },
    { label: 'Grievance Management' },
  ];

  grievances: GrievanceItem[] = [];
  filteredGrievances: GrievanceItem[] = [];
  stats: GrievanceSummaryStats = {
    total: 0,
    unread: 0,
    pending: 0,
    resolved: 0,
    closed: 0,
  };

  selectedGrievance: GrievanceItem | null = null;

  // Filters
  searchQuery: string = '';
  selectedCategory: string = 'All Categories';
  selectedStatus: string = 'Pending';
  selectedOrganisation: string = 'All';
  startDate: string = '';
  endDate: string = '';
  startDateDisplay: string = '';
  endDateDisplay: string = '';

  // Pagination
  currentPage: number = 1;
  pageSize: number = 10;
  totalServerItems: number = 0;

  categoryObjects: GrievanceCategoryItem[] = [];
  statuses: string[] = ['All Status', 'Pending', 'Resolved', 'Closed'];
  organisations: string[] = ['All'];

  // Modal State
  isModalOpen: boolean = false;
  modalConfig: ModalConfig = {
    title: 'Confirm Action',
    type: 'confirm',
  };
  pendingActionType: string = '';

  // Loading State
  isLoading: boolean = true;
  private hasInitialized: boolean = false;

  constructor(
    private grievanceService: GrievanceService,
    private adminService: AdminService,
    private translate: TranslateService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.scrollToTop();

    this.route.queryParams.subscribe((params) => {
      const paramStatus = params['status'];
      const resolvedStatus =
        paramStatus && this.statuses.includes(paramStatus) ? paramStatus : 'Pending';
      if (!this.hasInitialized) {
        this.selectedStatus = resolvedStatus;
        this.currentPage = 1;
        this.hasInitialized = true;
        if (!paramStatus) {
          this.syncStatusQueryParam();
        }
        this.loadStatsThenInitialData();
      } else if (resolvedStatus !== this.selectedStatus) {
        this.selectedStatus = resolvedStatus;
        this.currentPage = 1;
        this.loadData();
      }
    });
  }

  private loadStatsThenInitialData(): void {
    this.isLoading = true;
    this.grievanceService.getSummaryStats().subscribe({
      next: (s) => {
        this.stats = s;
        this.loadData();
        this.loadCategories();
        this.loadOrganisationOptions();
      },
      error: () => {
        this.loadData();
        this.loadCategories();
        this.loadOrganisationOptions();
      },
    });
  }

  private refreshStats(): void {
    this.grievanceService.getSummaryStats().subscribe({
      next: (s) => {
        this.stats = s;
      },
      error: () => {
        // ignore stats refresh error
      },
    });
  }

  private loadCategories(): void {
    this.grievanceService.getCategories().subscribe({
      next: (cats) => {
        if (cats) {
          this.categoryObjects = cats;
        }
      },
      error: () => {
        // ignore
      },
    });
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

  loadOrganisationOptions(): void {
    this.adminService.getAllOrganization().subscribe({
      next: (list) => {
        const items = Array.isArray(list) ? list : [];
        const names = items
          .map((o: any) => o?.organizationName || o?.orgName || o?.name || '')
          .filter(Boolean);
        if (names.length > 0) {
          this.organisations = Array.from(new Set(['All', ...this.organisations, ...names]));
        }
      },
      error: () => {
        // Fallback: organisations are still populated from loaded grievance rows
      },
    });
  }

  loadData(): void {
    this.isLoading = true;
    this.grievanceService
      .getGrievances({
        search: this.searchQuery,
        category: this.selectedCategory,
        status: this.selectedStatus,
        organisation: this.selectedOrganisation,
        startDate: this.startDate,
        endDate: this.endDate,
        page: this.currentPage,
        pageSize: this.pageSize,
      })
      .subscribe({
        next: (res) => {
          this.grievances = res?.data || [];
          this.totalServerItems = res?.total ?? this.grievances.length;
          const orgs = Array.from(new Set(this.grievances.map((g) => g.organisation).filter(Boolean)));
          if (orgs.length > 0) {
            this.organisations = Array.from(new Set(['All', ...this.organisations, ...orgs]));
          }
          this.filteredGrievances = [...this.grievances];
          this.isLoading = false;
        },
        error: () => {
          this.grievances = [];
          this.filteredGrievances = [];
          this.totalServerItems = 0;
          this.isLoading = false;
        },
      });
  }

  private syncStatusQueryParam(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { status: this.selectedStatus },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  onFilterChange(): void {
    this.currentPage = 1;
    this.syncStatusQueryParam();
    this.loadData();
  }

  onStartDateNativeChange(event: any): void {
    const val = event.target.value;
    if (!val) {
      this.startDate = '';
      this.startDateDisplay = '';
    } else {
      this.startDate = val;
      const parts = val.split('-');
      if (parts.length === 3) {
        const [y, m, d] = parts;
        this.startDateDisplay = `${d}/${m}/${y}`;
      }
    }
    if (this.startDate && this.endDate && this.endDate < this.startDate) {
      this.endDate = this.startDate;
      this.endDateDisplay = this.startDateDisplay;
    }
    this.onFilterChange();
  }

  onEndDateNativeChange(event: any): void {
    const val = event.target.value;
    if (!val) {
      this.endDate = '';
      this.endDateDisplay = '';
    } else {
      this.endDate = val;
      const parts = val.split('-');
      if (parts.length === 3) {
        const [y, m, d] = parts;
        this.endDateDisplay = `${d}/${m}/${y}`;
      }
    }
    if (this.startDate && this.endDate && this.endDate < this.startDate) {
      this.startDate = this.endDate;
      this.endDateDisplay = this.endDateDisplay;
    }
    this.onFilterChange();
  }

  onStartDateInput(event: any): void {
    const val = event.target.value.trim();
    this.startDateDisplay = val;
    if (!val) {
      this.startDate = '';
    } else {
      const parts = val.split('/');
      if (parts.length === 3 && parts[0].length === 2 && parts[1].length === 2 && parts[2].length === 4) {
        const [d, m, y] = parts;
        this.startDate = `${y}-${m}-${d}`;
      }
    }
    if (this.startDate && this.endDate && this.endDate < this.startDate) {
      this.endDate = this.startDate;
      this.endDateDisplay = this.startDateDisplay;
    }
    this.onFilterChange();
  }

  onEndDateInput(event: any): void {
    const val = event.target.value.trim();
    this.endDateDisplay = val;
    if (!val) {
      this.endDate = '';
    } else {
      const parts = val.split('/');
      if (parts.length === 3 && parts[0].length === 2 && parts[1].length === 2 && parts[2].length === 4) {
        const [d, m, y] = parts;
        this.endDate = `${y}-${m}-${d}`;
      }
    }
    if (this.startDate && this.endDate && this.endDate < this.startDate) {
      this.startDate = this.endDate;
      this.endDateDisplay = this.endDateDisplay;
    }
    this.onFilterChange();
  }

  triggerCalendar(inputElem: HTMLInputElement): void {
    if (inputElem && typeof inputElem.showPicker === 'function') {
      try {
        inputElem.showPicker();
      } catch {
        inputElem.focus();
        inputElem.click();
      }
    } else if (inputElem) {
      inputElem.focus();
      inputElem.click();
    }
  }

  filterByCardStatus(status: string): void {
    if (status === 'All Status') {
      this.selectedStatus = 'All Status';
    } else {
      this.selectedStatus = this.selectedStatus === status ? 'All Status' : status;
    }
    this.onFilterChange();
  }

  get hasActiveFilters(): boolean {
    return !!(
      this.searchQuery.trim() ||
      this.selectedCategory !== 'All Categories' ||
      this.selectedStatus !== 'Pending' ||
      this.selectedOrganisation !== 'All' ||
      this.startDate ||
      this.endDate
    );
  }

  resetFilters(): void {
    this.searchQuery = '';
    this.selectedCategory = 'All Categories';
    this.selectedStatus = 'Pending';
    this.selectedOrganisation = 'All';
    this.startDate = '';
    this.endDate = '';
    this.startDateDisplay = '';
    this.endDateDisplay = '';
    this.onFilterChange();
  }

  navigateToFullView(id: string): void {
    this.router.navigate(['/admin/all-grievances', id], {
      queryParams: { returnStatus: this.selectedStatus },
    });
  }

  openQuickStatusModal(grievance: GrievanceItem): void {
    if (!grievance || grievance.status === 'Resolved' || grievance.status === 'Closed') {
      return;
    }
    this.selectedGrievance = grievance;
    this.pendingActionType = 'update-status';
    const subtitle = grievance.submittedBy
      ? this.translate.instant('Update status for {{user}} ({{id}})', {
          user: grievance.submittedBy,
          id: grievance.id,
        })
      : this.translate.instant('Update status for {{id}}', {
          id: grievance.id,
        });
    this.modalConfig = {
      title: 'Update Grievance Status',
      subtitle,
      type: 'status-update',
      confirmText: 'Save Status',
      cancelText: 'Cancel',
      iconClass: 'fa-solid fa-pen-to-square',
      showCommentField: true,
      commentLabel: 'Admin Remarks',
      commentPlaceholder: 'Enter resolution notes or status comments (leave empty to clear)...',
      data: {
        status: grievance.status || 'Pending',
        adminRemarks: grievance.adminRemarks || '',
      },
    };
    this.isModalOpen = true;
  }

  onModalConfirm(event: { comment?: string; data?: any }): void {
    if (
      this.modalConfig.type === 'success' ||
      this.modalConfig.type === 'failure' ||
      this.modalConfig.type === 'error' ||
      this.modalConfig.type === 'validation'
    ) {
      this.isModalOpen = false;
      return;
    }

    this.isModalOpen = false;
    if (!this.selectedGrievance) return;

    if (this.pendingActionType === 'update-status') {
      const st = event.data?.status || 'Pending';
      const remarks = event.comment !== undefined ? event.comment.trim() : (this.selectedGrievance.adminRemarks || '');
      this.grievanceService.updateGrievanceStatus(this.selectedGrievance.id, st, remarks).subscribe({
        next: (res) => {
          this.refreshStats();
          this.loadData();
          this.modalConfig = {
            title: 'Success',
            message: res?.message && res.message !== 'Success'
              ? res.message
              : this.translate.instant('Grievance status updated to "{{status}}".', {
                  status: this.translate.instant(st),
                }),
            type: 'success',
            iconClass: 'fa-solid fa-circle-check',
            confirmText: 'OK',
            hideCancelBtn: true,
          };
          this.isModalOpen = true;
        },
        error: (err) => {
          console.error('Update status failed:', err);
          const msg = extractBackendErrorMessage(err);
          this.modalConfig = {
            title: 'Failure',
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
  }

  onPageChange(page: number): void {
    this.currentPage = page;
    this.loadData();
  }

  onPageSizeChange(size: number): void {
    this.pageSize = size;
    this.currentPage = 1;
    this.loadData();
  }

  get paginatedGrievances(): GrievanceItem[] {
    return this.filteredGrievances;
  }

  get totalPages(): number {
    return Math.ceil(this.totalServerItems / this.pageSize) || 1;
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

  getStatusIcon(status: string): string {
    switch (status) {
      case 'Pending':
        return 'fa-regular fa-clock';
      case 'Resolved':
        return 'fa-solid fa-circle-check';
      case 'Closed':
        return 'fa-solid fa-circle-xmark';
      default:
        return 'fa-solid fa-circle-info';
    }
  }
}
