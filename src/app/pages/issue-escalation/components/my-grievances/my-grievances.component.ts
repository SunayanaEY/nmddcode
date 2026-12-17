import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { GrievanceService } from '../../services/grievance.service';
import { GrievanceItem, GrievanceSummaryStats, GrievanceCategoryItem } from '../../models/grievance.model';
import { PaginationComponent } from '../pagination/pagination.component';
import { BreadcrumbComponent, BreadcrumbItem } from '../../../../components/breadcrumb/breadcrumb.component';
import { AuthService } from '../../../../services/auth.service';
import { TranslateModule } from '@ngx-translate/core';

@Component({
  selector: 'app-my-grievances',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    PaginationComponent,
    BreadcrumbComponent,
    TranslateModule,
  ],
  templateUrl: './my-grievances.component.html',
  styleUrls: ['./my-grievances.component.css'],
})
export class MyGrievancesComponent implements OnInit {
  breadcrumbItems: BreadcrumbItem[] = [];

  grievances: GrievanceItem[] = [];
  filteredGrievances: GrievanceItem[] = [];
  stats: GrievanceSummaryStats = {
    total: 0,
    unread: 0,
    pending: 0,
    resolved: 0,
    closed: 0,
  };

  // Filter Bar Values
  searchQuery: string = '';
  selectedCategory: string = 'All Categories';
  selectedStatus: string = 'Pending';
  startDate: string = '';
  endDate: string = '';
  startDateDisplay: string = '';
  endDateDisplay: string = '';

  // Pagination
  currentPage: number = 1;
  pageSize: number = 10;
  totalServerItems: number = 0;

  // Loading State
  isLoading: boolean = true;
  private hasInitialized: boolean = false;
  readonly validStatuses: string[] = ['All Status', 'Pending', 'Resolved', 'Closed'];

  categoryObjects: GrievanceCategoryItem[] = [];

  constructor(
    private grievanceService: GrievanceService,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    const role = this.authService.getUserRole();
    const dashboardUrl = role === 5 || role === 6 ? '/admin/dashboard' : '/admin/role-dashboard';
    this.breadcrumbItems = [
      { label: 'Dashboard', url: dashboardUrl },
      { label: 'My Grievances' },
    ];

    this.scrollToTop();
    this.route.queryParams.subscribe((params) => {
      const paramStatus = params['status'];
      const resolvedStatus =
        paramStatus && this.validStatuses.includes(paramStatus) ? paramStatus : 'Pending';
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
      },
      error: () => {
        this.loadData();
        this.loadCategories();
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
      // ignore scroll errors
    }
  }

  loadData(): void {
    this.isLoading = true;
    this.grievanceService
      .getGrievances({
        search: this.searchQuery,
        category: this.selectedCategory,
        status: this.selectedStatus,
        startDate: this.startDate,
        endDate: this.endDate,
        page: this.currentPage,
        pageSize: this.pageSize,
      })
      .subscribe({
        next: (res) => {
          this.grievances = res?.data || [];
          this.totalServerItems = res?.total ?? this.grievances.length;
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

  filterByCardStatus(status: string): void {
    if (status === 'All Status') {
      this.selectedStatus = 'All Status';
    } else {
      this.selectedStatus = this.selectedStatus === status ? 'All Status' : status;
    }
    this.onFilterChange();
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

  get hasActiveFilters(): boolean {
    return !!(
      this.searchQuery.trim() ||
      this.selectedCategory !== 'All Categories' ||
      this.selectedStatus !== 'Pending' ||
      this.startDate ||
      this.endDate
    );
  }

  resetFilters(): void {
    this.searchQuery = '';
    this.selectedCategory = 'All Categories';
    this.selectedStatus = 'Pending';
    this.startDate = '';
    this.endDate = '';
    this.startDateDisplay = '';
    this.endDateDisplay = '';
    this.onFilterChange();
  }

  viewGrievanceDetails(grievance: GrievanceItem): void {
    this.grievanceService.markAsRead(grievance.id).subscribe(() => {
      this.router.navigate(['/admin/my-grievances', grievance.id], {
        queryParams: { returnStatus: this.selectedStatus },
      });
    });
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
