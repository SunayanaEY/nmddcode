import { Component, OnInit, ViewChild } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { ParticipantFormComponent } from '../components/participant-form/participant-form.component';
import { Participant } from '../models/training.model';
import { TrainingService } from '../services/training.service';

@Component({
  selector: 'app-public-participant-registration',
  standalone: true,
  imports: [CommonModule, DatePipe, ParticipantFormComponent],
  templateUrl: './public-participant-registration.component.html',
  styleUrl: './public-participant-registration.component.css',
})
export class PublicParticipantRegistrationComponent implements OnInit {
  @ViewChild(ParticipantFormComponent)
  participantFormComponent?: ParticipantFormComponent;

  trainingId: number | null = null;
  trainingDetails: any = null;
  isLoadingTraining = false;
  loadError: string | null = null;
  isSubmitting = false;
  isUploadingPhoto = false;
  isSubmittedSuccess = false;
  lastSubmittedName = '';

  constructor(
    private route: ActivatedRoute,
    private trainingService: TrainingService,
    private toastr: ToastrService
  ) {}

  ngOnInit(): void {
    this.route.queryParams.subscribe((params) => {
      const rawId = params['trainingId'];
      const parsedId = Number(rawId);

      if (!rawId || Number.isNaN(parsedId) || parsedId <= 0) {
        this.trainingId = null;
        this.trainingDetails = null;
        this.loadError = 'Invalid or missing training link.';
        return;
      }

      this.trainingId = parsedId;
      this.loadTrainingDetails(parsedId);
    });
  }

  get formattedLocation(): string {
    if (!this.trainingDetails) return '-';
    const parts = [
      this.trainingDetails.venueBlock,
      this.trainingDetails.venueDistrict,
      this.trainingDetails.venueState,
    ]
      .map((val) => (val || '').trim())
      .filter((val) => val.length > 0);
    return parts.length > 0 ? parts.join(', ') : '-';
  }

  loadTrainingDetails(trainingId: number): void {
    this.isLoadingTraining = true;
    this.loadError = null;
    this.trainingService.getTrainingDetails(trainingId).subscribe({
      next: (response) => {
        this.isLoadingTraining = false;
        this.trainingDetails = response;
      },
      error: (err) => {
        this.isLoadingTraining = false;
        this.loadError =
          err?.error?.message ||
          'Unable to load training details. Please try again later.';
      },
    });
  }

  onParticipantSubmitted(event: {
    participant: Participant;
    prefix: string;
    registrationToken?: string | null;
  }): void {
    if (!this.trainingId) {
      this.toastr.error('Missing training ID.', 'Error');
      return;
    }

    if (!event.registrationToken) {
      this.toastr.error('Please verify your contact number first.', 'Error');
      return;
    }

    const { address, ...participant } = event.participant;
    const payload = {
      registrationToken: event.registrationToken,
      trainee: {
        ...participant,
        fatherName: participant.husbandName ? null : participant.fatherName,
        husbandName: participant.husbandName ?? null,
        mobileNo: participant.contactNumber,
        traineeAddress: address ?? '',
        trainingId: this.trainingId,
        trainingInstituteId: this.trainingDetails?.trainingInstituteId ?? null,
        photoId: participant.photoId ?? null,
      },
    };

    this.isSubmitting = true;
    this.trainingService.saveTraineeAfterOtp(payload).subscribe({
      next: (res) => {
        this.isSubmitting = false;
        this.lastSubmittedName = event.participant.name;
        this.isSubmittedSuccess = true;
        this.participantFormComponent?.resetForm();
        this.toastr.success(
          res?.message || 'Participant registered successfully!',
          'Success'
        );
      },
      error: (err) => {
        this.isSubmitting = false;
        this.toastr.error(
          err?.error?.message || 'Failed to submit participant details.',
          'Error'
        );
      },
    });
  }

  registerAnother(): void {
    this.isSubmittedSuccess = false;
    this.lastSubmittedName = '';
    this.participantFormComponent?.resetForm();
  }
}
