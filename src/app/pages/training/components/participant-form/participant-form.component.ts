import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { Subscription } from 'rxjs';
import {
  CroppedImageResult,
  ImageCropperModalComponent,
} from '../../../../components/image-cropper-modal/image-cropper-modal.component';
import { Participant } from '../../models/training.model';
import { TrainingService } from '../../services/training.service';

const ALLOWED_PREFIXES = ['Mr', 'Ms', 'Mrs', 'Dr', 'Prof'];

@Component({
  selector: 'app-participant-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ImageCropperModalComponent],
  templateUrl: './participant-form.component.html',
  styleUrl: './participant-form.component.css',
})
export class ParticipantFormComponent implements OnDestroy {
  @Input() submitButtonText = 'Submit';
  @Input() submitButtonClass = 'btn-primary';
  @Input() showCancelButton = true;
  @Input() cancelButtonText = 'Cancel';
  @Input() isSubmitting = false;

  @Output() formSubmitted = new EventEmitter<{
    participant: Participant;
    prefix: string;
  }>();
  @Output() formCanceled = new EventEmitter<void>();
  @Output() uploadingChange = new EventEmitter<boolean>();

  participantForm: FormGroup;
  photoPreview: string | null = null;
  photoId: number | null = null;
  photoError = '';
  isUploadingPhoto = false;
  showImageCropper = false;
  cropperInputFile: File | null = null;
  cropperOriginalFileName = 'trainee-photo.jpg';

  private dobSubscription?: Subscription;

  constructor(
    private fb: FormBuilder,
    private trainingService: TrainingService,
    private toastr: ToastrService
  ) {
    this.participantForm = this.createForm();
    this.setupAgeCalculation();
  }

  ngOnDestroy(): void {
    this.dobSubscription?.unsubscribe();
  }

  get guardianNameLabel(): string {
    return this.shouldUseHusbandName(
      this.participantForm.get('gender')?.value,
      this.participantForm.get('maritalStatus')?.value
    )
      ? "Husband's Name"
      : "Father's Name";
  }

  get guardianNamePlaceholder(): string {
    return `Enter ${this.guardianNameLabel}`;
  }

  get guardianNameRequiredMessage(): string {
    return `${this.guardianNameLabel} is required.`;
  }

  resetForm(): void {
    this.participantForm.reset({
      prefix: 'Mr',
      gender: '',
      maritalStatus: '',
      category: '',
    });
    this.photoPreview = null;
    this.photoId = null;
    this.photoError = '';
    this.showImageCropper = false;
    this.cropperInputFile = null;
  }

  patchParticipant(participant: Participant, fallbackPrefix = 'Mr'): void {
    const { prefix, name } = this.extractPrefixAndName(
      participant.name,
      fallbackPrefix
    );

    this.resetForm();
    this.participantForm.patchValue({
      prefix,
      name,
      age: participant.age,
      dob: participant.dob,
      gender: participant.gender,
      maritalStatus: participant.maritalStatus,
      contactNumber: participant.contactNumber,
      fatherName: participant.husbandName || participant.fatherName || '',
      category: participant.category ?? '',
      educationalQualification: participant.educationalQualification ?? '',
      recommendedBy: participant.recommendedBy ?? '',
      email:
        participant.email && participant.email.includes('xxxx')
          ? 'user@example.com'
          : participant.email || '',
      address: participant.address ?? '',
    });

    this.photoId = participant.photoId ?? null;
    if (this.photoId != null) {
      this.loadPhoto(this.photoId);
    }
  }

  submitForm(): void {
    if (this.participantForm.invalid) {
      this.participantForm.markAllAsTouched();
      this.toastr.error('Please fill all required fields correctly!');
      return;
    }

    const formValue = this.participantForm.getRawValue();
    const participant = this.buildParticipantFromForm(formValue);
    this.formSubmitted.emit({
      participant,
      prefix: formValue.prefix,
    });
  }

  onCancel(): void {
    this.formCanceled.emit();
  }

  allowOnlyNumbers(event: KeyboardEvent): void {
    const charCode = event.which ? event.which : event.keyCode;
    if (charCode < 48 || charCode > 57) {
      event.preventDefault();
    }
  }

  onPhotoSelect(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0] || null;
    if (input) {
      input.value = '';
    }

    if (!file) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      this.photoError = 'Please select a valid image file.';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      this.photoError = 'Image size should not exceed 2MB.';
      return;
    }

    this.photoError = '';
    this.cropperOriginalFileName = file.name || 'trainee-photo.jpg';
    this.cropperInputFile = file;
    this.showImageCropper = true;
  }

  onPhotoCropCanceled(): void {
    this.showImageCropper = false;
    this.cropperInputFile = null;
  }

  onPhotoCropLoadFailed(): void {
    this.photoError = 'Please select a valid image file.';
    this.onPhotoCropCanceled();
  }

  onPhotoCropApplied(event: CroppedImageResult): void {
    const croppedFile = new File(
      [event.blob],
      this.createCroppedFileName(this.cropperOriginalFileName, event.mimeType),
      { type: event.mimeType }
    );

    this.photoPreview = event.previewUrl;
    this.photoError = '';
    this.showImageCropper = false;
    this.cropperInputFile = null;
    this.setUploadingPhoto(true);

    this.trainingService.uploadTraineeImage(croppedFile, 'trainee').subscribe({
      next: (response) => {
        this.setUploadingPhoto(false);
        this.toastr.success('Image uploaded successfully!', 'Success');
        this.photoId = response.data.photoId;
      },
      error: () => {
        this.setUploadingPhoto(false);
        this.toastr.error(
          'Failed to upload trainee image. Try again !',
          'Error'
        );
      },
    });
  }

  private createForm(): FormGroup {
    const form = this.fb.group({
      name: [
        '',
        [
          Validators.required,
          Validators.minLength(2),
          Validators.maxLength(50),
          Validators.pattern(/^[a-zA-Z\s]+$/),
        ],
      ],
      age: [
        '',
        [
          Validators.required,
          Validators.min(1),
          Validators.max(120),
          Validators.pattern(/^[0-9]+$/),
        ],
      ],
      prefix: ['Mr', Validators.required],
      gender: ['', Validators.required],
      maritalStatus: ['', Validators.required],
      contactNumber: [
        '',
        [Validators.required, Validators.pattern(/^[6-9][0-9]{9}$/)],
      ],
      fatherName: [
        '',
        [
          Validators.required,
          Validators.minLength(2),
          Validators.maxLength(50),
          Validators.pattern(/^[a-zA-Z\s]+$/),
        ],
      ],
      category: ['', Validators.required],
      educationalQualification: ['', [Validators.maxLength(100)]],
      recommendedBy: ['', [Validators.maxLength(100)]],
      email: ['', [Validators.email]],
      dob: ['', [Validators.required, this.dateValidator]],
      address: ['', [Validators.maxLength(200)]],
    });

    form.get('age')?.disable();
    return form;
  }

  private setupAgeCalculation(): void {
    const ageControl = this.participantForm.get('age');
    const dobControl = this.participantForm.get('dob');

    this.dobSubscription = dobControl?.valueChanges.subscribe((value: any) => {
      if (!value) {
        ageControl?.setValue('', { emitEvent: false });
        return;
      }

      const dobDate = new Date(value);
      const today = new Date();
      let age = today.getFullYear() - dobDate.getFullYear();
      const monthDiff = today.getMonth() - dobDate.getMonth();
      if (
        monthDiff < 0 ||
        (monthDiff === 0 && today.getDate() < dobDate.getDate())
      ) {
        age--;
      }
      if (age < 0) age = 0;
      if (age > 120) age = 120;
      ageControl?.setValue(age, { emitEvent: false });
    });
  }

  private loadPhoto(photoId: number): void {
    this.trainingService.downloadTraineeImage(photoId).subscribe({
      next: (blob: Blob) => {
        this.photoPreview = URL.createObjectURL(blob);
      },
      error: (err) => {
        console.error('Failed to load photo', err);
      },
    });
  }

  private setUploadingPhoto(value: boolean): void {
    this.isUploadingPhoto = value;
    this.uploadingChange.emit(value);
  }

  private shouldUseHusbandName(
    gender: string | null | undefined,
    maritalStatus: string | null | undefined
  ): boolean {
    return (
      (gender || '').toLowerCase() === 'female' &&
      (maritalStatus || '').toLowerCase() === 'married'
    );
  }

  private buildParticipantFromForm(formValue: any): Participant {
    const useHusbandName = this.shouldUseHusbandName(
      formValue.gender,
      formValue.maritalStatus
    );

    return {
      name: `${formValue.prefix} ${formValue.name}`.trim(),
      age: formValue.age,
      gender: formValue.gender,
      maritalStatus: formValue.maritalStatus,
      contactNumber: formValue.contactNumber,
      fatherName: useHusbandName ? null : formValue.fatherName,
      husbandName: useHusbandName ? formValue.fatherName : null,
      email: formValue.email || '',
      dob: formValue.dob,
      category: formValue.category,
      educationalQualification: formValue.educationalQualification,
      recommendedBy: formValue.recommendedBy,
      photoId: this.photoId ?? null,
      address: formValue.address,
    };
  }

  private extractPrefixAndName(
    fullName: string,
    fallbackPrefix: string
  ): { prefix: string; name: string } {
    const trimmed = (fullName || '').trim();
    if (!trimmed) {
      return { prefix: fallbackPrefix || 'Mr', name: '' };
    }

    const firstSpace = trimmed.indexOf(' ');
    if (firstSpace === -1) {
      return { prefix: fallbackPrefix || 'Mr', name: trimmed };
    }

    const firstToken = trimmed.slice(0, firstSpace);
    const rest = trimmed.slice(firstSpace + 1).trim();
    if (ALLOWED_PREFIXES.includes(firstToken)) {
      return { prefix: firstToken, name: rest };
    }

    return { prefix: fallbackPrefix || 'Mr', name: trimmed };
  }

  private createCroppedFileName(
    originalFileName: string,
    mimeType: string
  ): string {
    const baseName =
      originalFileName.replace(/\.[^/.]+$/, '') || 'trainee-photo';
    if (mimeType.includes('jpeg') || mimeType.includes('jpg')) {
      return `${baseName}-cropped.jpg`;
    }
    if (mimeType.includes('webp')) {
      return `${baseName}-cropped.webp`;
    }
    return `${baseName}-cropped.png`;
  }

  private dateValidator(control: AbstractControl): ValidationErrors | null {
    if (!control.value) {
      return null;
    }

    const selectedDate = new Date(control.value);
    const today = new Date();
    const minDate = new Date();
    minDate.setFullYear(today.getFullYear() - 120);
    const adultThreshold = new Date();
    adultThreshold.setFullYear(today.getFullYear() - 18);

    today.setHours(0, 0, 0, 0);
    selectedDate.setHours(0, 0, 0, 0);
    minDate.setHours(0, 0, 0, 0);
    adultThreshold.setHours(0, 0, 0, 0);

    if (selectedDate > today) {
      return { futureDate: true };
    }

    if (selectedDate > adultThreshold) {
      return { tooYoung: true };
    }

    if (selectedDate < minDate) {
      return { tooOld: true };
    }

    return null;
  }
}
