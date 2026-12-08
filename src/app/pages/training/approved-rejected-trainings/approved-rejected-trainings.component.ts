import { CommonModule, DatePipe } from '@angular/common';
import { Component, ElementRef, ViewChild } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import {
  FormGroup,
  FormBuilder,
  Validators,
  FormsModule,
  ReactiveFormsModule,
} from '@angular/forms';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { ActivatedRoute } from '@angular/router';
import {
  BreadcrumbComponent,
  BreadcrumbItem,
} from '../../../components/breadcrumb/breadcrumb.component';
import {
  TableColumn,
  TableAction,
  TableComponent,
} from '../../../components/table/table.component';
import { TrainingsList, TraineeDetails } from '../models/training.model';
import { TrainingService } from '../services/training.service';
import { NgSelectModule } from '@ng-select/ng-select';
import { error } from 'console';
import { ToastrService } from 'ngx-toastr';
import { Router } from '@angular/router';
import { LatestCertificateLayoutComponent } from '../../latest-certificate-layout/latest-certificate-layout.component';
import { AdminService } from '../services/training-admin.service';

@Component({
  selector: 'app-approved-rejected-trainings',
  imports: [
    CommonModule,
    BreadcrumbComponent,
    TableComponent,
    NgSelectModule,
    ReactiveFormsModule,
    FormsModule,
    TranslateModule,
    LatestCertificateLayoutComponent,
  ],
  templateUrl: './approved-rejected-trainings.component.html',
  styleUrl: './approved-rejected-trainings.component.css',
})
export class ApprovedRejectedTrainingsComponent {
  trainingDetails: any;
  userRole: number | null = null;
  trainingScheduleUrl: string | null = null;
  isLoadingSchedule: boolean = false;
  isLoadingPendingTrainings: boolean = false;
  isLoadingApprovedTrainings: boolean = false;
  isLoadingRejectedTrainings: boolean = false;
  isLoadingTrainees: boolean = false;
  activeTab: 'pending' | 'approved' | 'rejected' = 'pending';
  private loadedTabs: Set<string> = new Set();
  @ViewChild('trainingDetailsModal')
  trainingDetailsModal!: ElementRef;
  @ViewChild('certificateModal')
  certificateModal!: ElementRef;
  @ViewChild('traineeQrModal')
  traineeQrModal!: ElementRef;
  submitted: Boolean = false;
  certificateData: any = null;
  selectedTraineeForCertificate: any = null;
  selectedTrainingForQr: any = null;
  trainingForm!: FormGroup;
  isExportCSV: Boolean = true;
  isExportPdf: Boolean = true;
  isBulkCertDownload: Boolean = true;
  fileName: String = 'All_trainings_';
  fileNameTrainees: String = 'All_trainee_List_';
  traineesFile: String = 'All_trainee_List_';
  pdfHeaders: Array<string> = [
    'Sr.No.',
    'Training Title',
    'Scheme',
    'Training Institute',
    'Trainer Name',
    'Location',
    'Start Date',
    'End Date',
    'Status',
    'Address'
  ];
  columnKeys: Array<string> = [
    'trainingTitle',
    'scheme',
    'trainingInstituteName',
    'trainerName',
    'location',
    'startDate',
    'endDate',
    'rejectionRemark',
    'status',
    'Address'
  ];
  breadcrumbItems: BreadcrumbItem[] = [
    { label: 'Dashboard', url: '/admin/role-dashboard' },
    { label: 'Approved/Rejected Trainings' },
  ];

  // Table columns for Approved Trainings (without remark column)
  tableColumnsApproved: TableColumn[] = [
    {
      key: 'trainingTitle',
      header: 'Training Title',
      isLink: true,
      linkHandler: (row) => this.openTrainingDetails(row),
      linkCondition: (row) => row.status !== 'Certificate Approved / Rejected',
    },
    { key: 'scheme', header: 'Scheme' },
    { key: 'trainingInstituteName', header: 'Training Institute' },
    { key: 'trainerName', header: 'Trainer Name' },
    { key: 'location', header: 'Location' },
    { key: 'venueAddress', header: 'Training Venue' },
    { key: 'startDate', header: 'Start Date' },
    { key: 'endDate', header: 'End Date' },
    { key: 'status', header: 'Status' },
  ];

  // Table columns for Rejected Trainings (with remark column)
    tableColumnsRejected: TableColumn[] = [
    {key: 'trainingTitle', header: 'Training Title'},
    { key: 'scheme', header: 'Scheme' },
    { key: 'trainingInstituteName', header: 'Training Institute' },
    { key: 'trainerName', header: 'Trainer Name' },
    { key: 'location', header: 'Location' },
    { key: 'venueAddress', header: 'Training Venue' },
    { key: 'startDate', header: 'Start Date' },
    { key: 'endDate', header: 'End Date' },
    { key: 'status', header: 'Status' },
    { key: 'rejectionRemark', header: 'Remarks'},
  ];

  tableColumnsPending: TableColumn[] = [
    {
      key: 'trainingTitle',
      header: 'Training Title',
    },
    { key: 'scheme', header: 'Scheme' },
    { key: 'trainingInstituteName', header: 'Training Institute' },
    { key: 'trainerName', header: 'Trainer Name' },

    { key: 'location', header: 'Location' },
    { key: 'venueAddress', header: 'Training Venue' },
    { key: 'startDate', header: 'Start Date' },
    { key: 'endDate', header: 'End Date' },
    { key: 'status', header: 'Status' },
  ];
  tableActionsPending: TableAction[] = [
    { name: 'view', icon: 'bi bi-eye', class: 'btn-info', title: 'View' },
    { name: 'delete', icon: 'bi bi-trash-fill', class: 'btn-danger', title: 'Delete Training' },
  ];

  tableActions: TableAction[] = [
    { name: 'view', icon: 'bi bi-eye', class: 'btn-info', title: 'View' },
    {
      name: 'edit',
      icon: 'bi bi-pencil-fill',
      class: 'btn-info',
      title: 'Add Data',
      condition: (row: any) => row.status !== 'Certificate Approved / Rejected',
    },
    {
      name: 'showTraineeQr',
      icon: 'bi bi-qr-code',
      class: 'btn-primary',
      title: 'Show Trainee QR',
      condition: (row: any) =>
        String(row?.status || '').trim().toLowerCase() ===
        'approved by institute head',
    },
  ];
  tableActions2: TableAction[] = [
    { name: 'view', icon: 'bi bi-eye', class: 'btn-info', title: 'View' },
    // { name: 'download', icon: 'bi bi-download', class: 'btn-success', title: 'Download' },
  ];

  trainingsList: TrainingsList[] = [];
  trainingsList2: TrainingsList[] = [];
  trainingsList3: TrainingsList[] = [];
  traineeList: TraineeDetails[] = [];

  pdfHeadersTrainee: Array<string> = [
    'Sr.No.',
    'UIN',
    'Name',
    'Age',
    'Gender',
    'Contact',
    'Email',
    'Status',
    'Rejection Remark',
  ];
  columnKeysTrainee: Array<string> = [
    'uin',
    'name',
    'age',
    'gender',
    'contactNumber',
    'email',
    'status',
    'rejectionRemarks',
  ];

  tableColumnsTrainee: TableColumn[] = [
    { key: 'uin', header: 'UIN' },
    { key: 'name', header: 'Name' },
    { key: 'age', header: 'Age' },
    { key: 'gender', header: 'Gender' },
    { key: 'contactNumber', header: 'Contact' },
    { key: 'email', header: 'Email' },
    { key: 'status', header: 'Status' },
    { key: 'rejectionRemarks', header: 'Rejection Remark' },
  ];

  tableActionsTrainee: TableAction[] = [
    {
      name: 'download',
      icon: 'bi bi-download',
      class: 'btn-success',
      title: 'Download certificate',
      condition: (row: any) => this.canShowCertificateDownload(row),
    },
  ];

  constructor(
    private formBuilder: FormBuilder,
    private modalService: NgbModal,
    private trainingsService: TrainingService,
    private adminService: AdminService,
    private toastr: ToastrService,
    private router: Router,
    private route: ActivatedRoute
  ) {}
  filteredData = [...this.trainingsList];

  ngOnInit(): void {
    this.getRole();
    this.route.fragment.subscribe((fragment) => {
      if (fragment) {
        setTimeout(() => {
          document.getElementById(fragment)?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        }, 300); // delay ensures page is rendered
      }
    });
    this.trainingForm = this.formBuilder.group({
      id: [''],
      comment: ['', [Validators.required]],
      status: ['', [Validators.required]],
    });
    this.loadPendingTrainings();
  }

  private loadPendingTrainings(): void {
    if (this.loadedTabs.has('pending')) return;
    this.isLoadingPendingTrainings = true;
    this.trainingsService.getAllInitialStageTrainings().subscribe({
      next: (res) => {
        this.trainingsList3 = res;
        this.filteredData = [...this.trainingsList3];
        let index = 0;
        this.trainingsList3.forEach((ele) => {
          const datePipe = new DatePipe('en-US');
          ele['location'] = this.formatLocation(
            ele['venueBlock'],
            ele['venueDistrict'],
            ele['venueState']
          );
          ele['startDate'] = datePipe.transform(ele['startDate'], 'dd/MM/yyyy')!;
          ele['endDate'] = datePipe.transform(ele['endDate'], 'dd/MM/yyyy')!;
          this.trainingsList3[index] = ele;
          index++;
        });
        this.isLoadingPendingTrainings = false;
        this.loadedTabs.add('pending');
      },
      error: () => {
        this.isLoadingPendingTrainings = false;
        this.toastr.error('Error while fetching pending trainings!');
      },
    });
  }

  private loadApprovedTrainings(): void {
    if (this.loadedTabs.has('approved')) return;
    this.isLoadingApprovedTrainings = true;
    this.trainingsService.getApprovedTrainings().subscribe({
      next: (res) => {
        this.trainingsList = res;
        this.filteredData = [...this.trainingsList];
        let index = 0;
        this.trainingsList.forEach((ele) => {
          const datePipe = new DatePipe('en-US');
          ele['location'] = this.formatLocation(
            ele['venueBlock'],
            ele['venueDistrict'],
            ele['venueState']
          );
          ele['startDate'] = datePipe.transform(ele['startDate'], 'dd/MM/yyyy')!;
          ele['endDate'] = datePipe.transform(ele['endDate'], 'dd/MM/yyyy')!;
          this.trainingsList[index] = ele;
          index++;
        });
        this.isLoadingApprovedTrainings = false;
        this.loadedTabs.add('approved');
      },
      error: () => {
        this.isLoadingApprovedTrainings = false;
        this.toastr.error('Error while fetching approved trainings!');
      },
    });
  }

  private loadRejectedTrainings(): void {
    if (this.loadedTabs.has('rejected')) return;
    this.isLoadingRejectedTrainings = true;
    this.trainingsService.getRejectedTrainings().subscribe({
      next: (res) => {
        this.trainingsList2 = res;
        let index = 0;
        this.trainingsList2.forEach((ele) => {
          const datePipe = new DatePipe('en-US');
          ele['location'] = this.formatLocation(
            ele['venueBlock'],
            ele['venueDistrict'],
            ele['venueState']
          );
          ele['startDate'] = datePipe.transform(ele['startDate'], 'dd/MM/yyyy')!;
          ele['endDate'] = datePipe.transform(ele['endDate'], 'dd/MM/yyyy')!;
          this.trainingsList2[index] = ele;
          index++;
        });
        this.isLoadingRejectedTrainings = false;
        this.loadedTabs.add('rejected');
      },
      error: () => {
        this.isLoadingRejectedTrainings = false;
        this.toastr.error('Error while fetching rejected trainings!');
      },
    });
  }

  getRole() {
    const userData = sessionStorage.getItem('user');
    if (userData) {
      const user = JSON.parse(userData);
      this.userRole = user.role;
    }
  }
  openTrainingDetails(row: any) {
    // alert('Training insititue : ' + this.trainingInstituteId);
    this.router.navigate(['/admin/All-Trainings'], {
      state: {
        trainingData: row,
      },
    });
  }
  handleTableAction(event: { action: string; item: any; index: number }): void {
    if (event.action === 'download') {
      // Handle certificate download for trainee
      this.downloadCertificate(event.item);
      return;
    }

    if (event.action === 'showTraineeQr') {
      this.openTraineeQrModal(event.item);
      return;
    }

    if (event.action === 'edit') {
      this.openTrainingDetails(event.item);
    }

    if (event.action === 'delete') {
      const confirmed = window.confirm(
        `Are you sure you want to delete the training "${event.item.trainingTitle}"? This action cannot be undone.`
      );
      if (!confirmed) return;

      const trainingId = event.item.id;
      this.trainingsService.deleteTraining(trainingId).subscribe({
        next: (res) => {
          if (res && res.success) {
            this.toastr.success('Training deleted successfully!');
            this.trainingsList3 = this.trainingsList3.filter(
              (t: any) => t.id !== trainingId
            );
          } else {
            this.toastr.error(res?.message || 'Failed to delete training.');
          }
        },
        error: (err) => {
          const msg = err?.error?.message || 'Error while deleting training!';
          this.toastr.error(msg);
        },
      });
      return;
    }

    if (event.action === 'view') {
      // Handle view action

      this.traineeList = [];
      this.isLoadingTrainees = true;
      this.trainingDetails = event.item;
      this.prepareTrainingScheduleUrl();
      this.fileNameTrainees = this.traineesFile;
      this.fileNameTrainees =
        this.fileNameTrainees +
        this.trainingDetails.trainingInstituteName +
        '_' +
        this.trainingDetails.trainingTitle +
        '_';
      this.trainingsService
        .getTraineeList(this.trainingDetails.id)
        .subscribe({
          next: (res) => {
            this.traineeList = res.data;
            this.isLoadingTrainees = false;
          },
          error: () => {
            this.isLoadingTrainees = false;
            this.toastr.error('Error while fetching trainee data!');
          },
        });

      this.modalService.open(this.trainingDetailsModal, {
        size: 'xl',
        scrollable: true,
        backdrop: 'static',
        keyboard: false,
      });
    }
  }

  filters = {
    trainingTitle: null,
    scheme: null,
    trainingInstituteName: null,
    trainerName: null,
    location: null,
    startDate: null,
    endDate: null,
    status: null,
  };

  applyFilters(): void {
    this.filteredData = this.trainingsList.filter((row) => {
      return (
        (!this.filters.trainingTitle ||
          row.trainingTitle === this.filters.trainingTitle) &&
        (!this.filters.scheme || row.scheme === this.filters.scheme) &&
        (!this.filters.trainingInstituteName ||
          row.trainingInstituteName === this.filters.trainingInstituteName) &&
        (!this.filters.trainerName ||
          row.trainerName === this.filters.trainerName) &&
        (!this.filters.location || row.location === this.filters.location) &&
        (!this.filters.startDate ||
          row.startDate === this.filters.startDate) &&
        (!this.filters.status || row.status === this.filters.status)

        // (!this.filters.sync_status || row.sync_status.toString() === this.filters.sync_status.toString()) &&
      );
    });

    this.filteredData.forEach((ele) => {
      console.log(ele.trainingTitle);
    });
  }
  uniqueValuesTrainingTitle(): any[] {
    return [
      ...new Set(this.trainingsList.map((item) => item['trainingTitle'])),
    ];
  }

  uniqueValuesStartDate(): any[] {
    return [...new Set(this.trainingsList.map((item) => item['startDate']))];
  }
  uniqueValuesEndDate(): any[] {
    return [...new Set(this.trainingsList.map((item) => item['endDate']))];
  }

  uniqueValuesScheme(): any[] {
    return [...new Set(this.trainingsList.map((item) => item['scheme']))];
  }

  uniqueValuesInstituteName(): any[] {
    return [
      ...new Set(
        this.trainingsList.map((item) => item['trainingInstituteName'])
      ),
    ];
  }
  uniqueValuesTrainerName(): any[] {
    return [...new Set(this.trainingsList.map((item) => item['trainerName']))];
  }
  uniqueValueslocation(): any[] {
    return [...new Set(this.trainingsList.map((item) => item['location']))];
  }

  uniqueValuesStatus(): any[] {
    return [...new Set(this.trainingsList.map((item) => item['status']))];
  }

  private formatLocation(
    venueBlock: string | null | undefined,
    venueDistrict: string | null | undefined,
    venueState: string | null | undefined
  ): string {
    return [venueBlock, venueDistrict, venueState]
      .map((value) => (value || '').trim())
      .filter((value) => value.length > 0)
      .join(', ');
  }

  getTrainingDurationInDays(
    startDate: string | null | undefined,
    endDate: string | null | undefined
  ): string {
    const start = this.parseTrainingDate(startDate);
    const end = this.parseTrainingDate(endDate);

    if (!start || !end) {
      return '-';
    }

    const millisecondsPerDay = 24 * 60 * 60 * 1000;
    const diffInDays =
      Math.floor((end.getTime() - start.getTime()) / millisecondsPerDay) + 1;

    if (diffInDays <= 0) {
      return '-';
    }

    return `${diffInDays} ${diffInDays === 1 ? 'Day' : 'Days'}`;
  }

  private parseTrainingDate(
    value: string | null | undefined
  ): Date | null {
    const raw = (value || '').trim();
    if (!raw) {
      return null;
    }

    const formattedDateMatch = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (formattedDateMatch) {
      const [, day, month, year] = formattedDateMatch;
      return new Date(Number(year), Number(month) - 1, Number(day));
    }

    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }

    return new Date(
      parsed.getFullYear(),
      parsed.getMonth(),
      parsed.getDate()
    );
  }

  reset() {}

  setActiveTab(tab: 'pending' | 'approved' | 'rejected') {
    this.activeTab = tab;
    if (tab === 'pending') this.loadPendingTrainings();
    if (tab === 'approved') this.loadApprovedTrainings();
    if (tab === 'rejected') this.loadRejectedTrainings();
  }

  open() {}
  get formControls() {
    return this.trainingForm.controls;
  }

  keyFunc() {}

  modalDismiss() {
    this.modalService.dismissAll();
    this.ngOnInit();
  }

  openTraineeQrModal(training: any): void {
    this.selectedTrainingForQr = training;
    this.modalService.open(this.traineeQrModal, {
      size: 'lg',
      centered: true,
      backdrop: 'static',
      keyboard: false,
    });
  }

  downloadCertificate(trainee: any): void {
    this.selectedTraineeForCertificate = trainee;

    // Call the getCertificateDetails API
    this.trainingsService
      .getCertificateDetails(
        trainee.uin || '',
        trainee.email || '',
        trainee.contactNumber || ''
      )
      .subscribe({
        next: (response) => {
          if (response && response.success) {
            this.certificateData = response.data;
            this.certificateData.location = response.data.venueBlock
              ? response.data.venueBlock
              : '' + response.data.venueBlock && response.data.venueDistrict
              ? ', '
              : '' + response.data.venueDistrict
              ? response.data.venueDistrict
              : '' + response.data.venueDistrict && response.data.venueState
              ? ', '
              : '' + response.data.venueState
              ? response.data.venueState
              : '';
            // Open certificate modal
            this.modalService.open(this.certificateModal, {
              size: 'xl',
              scrollable: true,
              backdrop: 'static',
              keyboard: false,
            });
          } else {
            this.toastr.error(
              response.message || 'Failed to load certificate details',
              'Error'
            );
          }
        },
        error: (error) => {
          const errorMessage =
            error.error?.message ||
            'An error occurred while loading certificate details';
          this.toastr.error(errorMessage, 'Error');
          console.error('Error loading certificate details:', error);
        },
      });
  }

  canShowCertificateDownload(row: any): boolean {
    const status = String(row?.status || '').trim().toLowerCase();
    return (
      status === 'approved by state head' ||
      status === 'approved by organization' ||
      status === 'approved by organisation' ||
      status === 'certificate issued & downloaded'
    );
  }

  async toBlobUrl(fileName: string): Promise<string> {
    return new Promise((resolve, reject) => {
      this.adminService.downloadInstituteImage(fileName).subscribe({
        next: (blob: Blob) => {
          const url = window.URL.createObjectURL(blob);
          resolve(url);
        },
        error: (err) => {
          console.error('Error fetching file blob:', err);
          reject(err);
        },
      });
    });
  }

  async prepareTrainingScheduleUrl() {
    this.trainingScheduleUrl = null;
    this.isLoadingSchedule = false;

    if (this.trainingDetails?.trainingScheduleDetail) {
      try {
        this.isLoadingSchedule = true;
        this.trainingScheduleUrl = await this.toBlobUrl(
          this.trainingDetails.trainingScheduleDetail
        );
      } catch (error) {
        console.error('Failed to load training schedule:', error);
        this.trainingScheduleUrl = null;
      } finally {
        this.isLoadingSchedule = false;
      }
    }
  }
}
