import { Component, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastrService } from 'ngx-toastr';
import { ActivatedRoute, Router } from '@angular/router';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import {
  BreadcrumbComponent,
  BreadcrumbItem,
} from '../../../components/breadcrumb/breadcrumb.component';
import {
  TableComponent,
  TableColumn,
  TableAction,
} from '../../../components/table/table.component';
import { Participant } from '../models/training.model';
import { TrainingService } from '../../../pages/training/services/training.service';
import { AdminService } from '../services/training-admin.service';
import { ParticipantFormComponent } from '../components/participant-form/participant-form.component';

@Component({
  selector: 'app-manual-training-upload',
  standalone: true,
  imports: [
    CommonModule,
    BreadcrumbComponent,
    TableComponent,
    ParticipantFormComponent,
  ],
  templateUrl: './manual-training-upload.component.html',
  styleUrl: './manual-training-upload.component.css',
})
export class ManualTrainingUploadComponent implements OnInit {
  @ViewChild(ParticipantFormComponent)
  participantFormComponent?: ParticipantFormComponent;

  participants: Participant[] = [];
  editingIndex: number = -1;
  selectedPrefix: string = 'Mr';
  selectedParticipant: Participant | null = null;
  isSpinning: boolean = false;
  trainingDetails: any = null;
  trainingScheduleUrl: string | null = null;
  isLoadingSchedule: boolean = false;
  trainingId: any;
  trainingManagerId: any;
  trainingInstituteId: any;

  breadcrumbItems: BreadcrumbItem[] = [
    { label: 'Dashboard', url: '/admin/role-dashboard' },
    {
      label: 'Schedule Training',
      url: '/admin/training-certificate-generation',
    },
    { label: 'Manual Training Upload' },
  ];
  tableColumns: TableColumn[] = [
    { key: 'name', header: 'Name' },
    { key: 'age', header: 'Age' },
    { key: 'gender', header: 'Gender' },
    { key: 'dob', header: 'DOB' },
    { key: 'contactNumber', header: 'Contact Number' },
    {
      key: 'fatherName',
      header: "Father/Husband's Name",
      transform: (value: string | null, item: Participant) =>
        item.husbandName || value || '-',
    },
    { key: 'email', header: 'Email(Optional)' },
    { key: 'address', header: 'Address' },
  ];
  tableActions: TableAction[] = [
    { name: 'edit', icon: 'bi-pencil', class: 'btn-edit', title: 'Edit' },
    { name: 'delete', icon: 'bi-trash', class: 'btn-delete', title: 'Delete' },
  ];

  constructor(
    private modalService: NgbModal,
    private trainingService: TrainingService,
    private adminService: AdminService,
    private toastr: ToastrService,
    private route: ActivatedRoute,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.trainingId = this.route.snapshot.queryParams['trainingId'];
    this.getTrainingInstituteId();
    this.getTrainingDetails(this.trainingId);
  }

  getTrainingInstituteId() {
    const userData = sessionStorage.getItem('user');
    if (userData) {
      const user = JSON.parse(userData);
      this.trainingInstituteId = user.trainingHeadId;
    }
  }

  getTrainingManagerId() {
    const userData = sessionStorage.getItem('user');
    if (userData) {
      const user = JSON.parse(userData);
      this.trainingManagerId = user.trainingManagerId;
    }
  }

  getTrainingDetails(trainingId: number) {
    this.isSpinning = true;
    this.trainingService.getTrainingDetails(trainingId).subscribe({
      next: (response) => {
        this.isSpinning = false;
        this.trainingDetails = response;
        this.prepareTrainingScheduleUrl();
      },
      error: () => {
        this.isSpinning = false;
      },
    });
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
          this.trainingDetails.trainingScheduleDetail,
        );
      } catch (error) {
        console.error('Failed to load training schedule:', error);
        this.trainingScheduleUrl = null;
      } finally {
        this.isLoadingSchedule = false;
      }
    }
  }

  openAddModal(isEdit: boolean): void {
    if (!isEdit) {
      this.editingIndex = -1;
      this.participantFormComponent?.resetForm();
    }

    const modalElement = document.getElementById('addParticipantModal');
    if (modalElement) {
      const modal = new (window as any).bootstrap.Modal(modalElement);
      modal.show();
    }
  }

  onParticipantFormSubmitted(event: {
    participant: Participant;
    prefix: string;
  }): void {
    this.selectedPrefix = event.prefix;
    if (this.editingIndex === -1) {
      this.participants.push(event.participant);
      this.closeModal();
      this.toastr.success('Participant added successfully!');
    } else {
      this.participants[this.editingIndex] = event.participant;
      this.editingIndex = -1;
      this.closeModal();
      this.toastr.success('Participant updated successfully!');
    }
  }

  onParticipantFormCanceled(): void {
    this.closeModal();
  }

  onPhotoUploadingChange(uploading: boolean): void {
    this.isSpinning = uploading;
  }

  handleTableAction(event: { action: string; item: any; index: number }): void {
    switch (event.action) {
      case 'edit':
        this.editParticipant(event.index);
        break;
      case 'delete':
        this.deleteParticipant(event.index);
        break;
      case 'view':
        this.viewParticipant(event.index);
        break;
    }
  }

  editParticipant(index: number): void {
    this.editingIndex = index;
    const participant = this.participants[index];

    this.openAddModal(true);
    this.participantFormComponent?.patchParticipant(
      participant,
      this.selectedPrefix,
    );
  }

  deleteParticipant(index: number): void {
    if (confirm('Are you sure you want to delete this participant?')) {
      this.participants.splice(index, 1);
    }
  }

  viewParticipant(index: number): void {
    this.selectedParticipant = this.participants[index];
    const modalElement = document.getElementById('viewParticipantModal');
    if (modalElement) {
      const modal = new (window as any).bootstrap.Modal(modalElement);
      modal.show();
    }
  }

  submitTraineesData() {
    const trainingId = this.trainingId;
    const trainingInstituteId = this.trainingInstituteId;
    const payload = this.participants.map(({ address, ...participant }) => ({
      ...participant,
      fatherName: participant.husbandName ? null : participant.fatherName,
      husbandName: participant.husbandName ?? null,
      traineeAddress: address ?? '',
      trainingId: trainingId,
      trainingInstituteId: trainingInstituteId,
      photoId: participant.photoId ?? null,
    }));

    this.isSpinning = true;

    this.trainingService.submitTrainees(payload).subscribe({
      next: () => {
        this.isSpinning = false;
        this.toastr.success('Participants submitted successfully!', 'Success');
        this.router.navigate(['/admin/approvedrejectedTrainings']);
      },
      error: () => {
        this.isSpinning = false;
        this.toastr.error('Failed to submit participants.', 'Error');
      },
    });
  }

  private closeModal(): void {
    this.participantFormComponent?.resetForm();
    const modalElement = document.getElementById('addParticipantModal');
    if (modalElement) {
      const modal = (window as any).bootstrap.Modal.getInstance(modalElement);
      if (modal) {
        modal.hide();
      }
    }
  }

  formatSerialNumber(index: number): string {
    return String(index + 1).padStart(2, '0');
  }
}
