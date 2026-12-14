import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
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
export class ParticipantFormComponent implements OnChanges, OnDestroy {
  @Input() submitButtonText = 'Submit';
  @Input() submitButtonClass = 'btn-primary';
  @Input() showCancelButton = true;
  @Input() cancelButtonText = 'Cancel';
  @Input() isSubmitting = false;
  @Input() requireContactVerification = false;

  @Output() formSubmitted = new EventEmitter<{
    participant: Participant;
    prefix: string;
    registrationToken?: string | null;
  }>();
  @Output() formCanceled = new EventEmitter<void>();
  @Output() uploadingChange = new EventEmitter<boolean>();

  participantForm: FormGroup;
  otpControl = new FormControl('', [
    Validators.required,
    Validators.pattern(/^[0-9]{4,8}$/),
  ]);
  isSendingOtp = false;
  isVerifyingOtp = false;
  isCheckingExistingTrainees = false;
  otpSent = false;
  isContactVerified = false;
  isExistingRecordReady = false;
  showExistingTraineeDialog = false;
  existingTrainees: any[] = [];
  otpReferenceId: string | null = null;
  registrationToken: string | null = null;
  resendCooldown = 0;

  photoPreview: string | null = null;
  photoId: number | null = null;
  photoError = '';
  isUploadingPhoto = false;
  showImageCropper = false;
  cropperInputFile: File | null = null;
  cropperOriginalFileName = 'trainee-photo.jpg';

  @ViewChild('cameraVideo') cameraVideo?: ElementRef<HTMLVideoElement>;
  @ViewChild('cameraInput') cameraInput?: ElementRef<HTMLInputElement>;
  showCameraModal = false;
  isStartingCamera = false;
  cameraError = '';
  cameraFacingMode: 'user' | 'environment' = 'user';
  capturedSelfiePreview: string | null = null;
  capturedSelfieFile: File | null = null;
  private cameraStream: MediaStream | null = null;

  private dobSubscription?: Subscription;
  private resendTimerId?: ReturnType<typeof setInterval>;
  private readonly gatedControlNames = [
    'prefix',
    'name',
    'gender',
    'maritalStatus',
    'fatherName',
    'category',
    'educationalQualification',
    'recommendedBy',
    'email',
    'dob',
    'address',
  ] as const;

  constructor(
    private fb: FormBuilder,
    private trainingService: TrainingService,
    private toastr: ToastrService
  ) {
    this.participantForm = this.createForm();
    this.setupAgeCalculation();
    this.updateFormLockState();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['requireContactVerification']) {
      this.resetVerificationState();
      this.updateFormLockState();
    }
  }

  ngOnDestroy(): void {
    this.dobSubscription?.unsubscribe();
    this.clearResendCooldown();
    this.stopCameraStream();
  }

  get isFormLocked(): boolean {
    return (
      this.requireContactVerification &&
      (!this.isContactVerified || !this.isExistingRecordReady)
    );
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
    this.resetVerificationState();
    this.participantForm.reset({
      prefix: 'Mr',
      gender: '',
      maritalStatus: '',
      category: '',
    });
    this.updateFormLockState();
    this.photoPreview = null;
    this.photoId = null;
    this.photoError = '';
    this.showImageCropper = false;
    this.cropperInputFile = null;
    this.closeCameraModal();
  }

  sendOtp(): void {
    if (this.isSendingOtp || this.isContactVerified) {
      return;
    }

    const contactControl = this.participantForm.get('contactNumber');
    if (contactControl?.invalid) {
      contactControl.markAsTouched();
      this.toastr.error('Please enter a valid 10-digit mobile number.');
      return;
    }

    const mobileNo = String(contactControl?.value || '').trim();
    if (!mobileNo) {
      contactControl?.markAsTouched();
      this.toastr.error('Contact number is required.');
      return;
    }

    this.requestOtp(mobileNo, false);
  }

  resendOtp(): void {
    if (this.resendCooldown > 0 || this.isSendingOtp || this.isContactVerified) {
      return;
    }
    const contactControl = this.participantForm.get('contactNumber');
    const mobileNo = String(contactControl?.value || '').trim();
    if (!mobileNo) {
      this.changeContactNumber();
      return;
    }

    this.requestOtp(mobileNo, true);
  }

  private requestOtp(mobileNo: string, isResend: boolean): void {
    this.isSendingOtp = true;
    this.trainingService.sendRegistrationOtp(mobileNo).subscribe({
      next: (res: any) => {
        this.isSendingOtp = false;
        const referenceId = res?.referenceId ?? res?.data?.referenceId ?? null;
        if (!referenceId) {
          this.toastr.error(
            `Unable to ${isResend ? 'resend' : 'send'} OTP. Reference ID missing in response.`,
            'Error'
          );
          return;
        }

        this.otpReferenceId = referenceId;
        this.otpSent = true;
        this.isContactVerified = false;
        this.registrationToken = null;
        this.otpControl.reset('');
        this.updateFormLockState();
        this.startResendCooldown();
        this.toastr.success(
          res?.message || 'OTP sent successfully.',
          'Success'
        );
      },
      error: (err) => {
        this.isSendingOtp = false;
        this.toastr.error(
          err?.error?.message ||
            `Failed to ${isResend ? 'resend' : 'send'} OTP. Please try again.`,
          'Error'
        );
      },
    });
  }

  verifyOtp(): void {
    if (this.isVerifyingOtp || this.isContactVerified) {
      return;
    }

    if (this.otpControl.invalid) {
      this.otpControl.markAsTouched();
      this.toastr.error('Please enter a valid numeric OTP.');
      return;
    }

    if (!this.otpReferenceId) {
      this.toastr.error('Please send an OTP first.');
      return;
    }

    const otp = String(this.otpControl.value || '').trim();
    this.isVerifyingOtp = true;
    this.trainingService.verifyRegistrationOtp(this.otpReferenceId, otp).subscribe({
      next: (res: any) => {
        this.isVerifyingOtp = false;
        this.registrationToken =
          res?.registrationToken ?? res?.data?.registrationToken ?? null;
        this.isContactVerified = true;
        this.otpSent = false;
        this.clearResendCooldown();
        this.toastr.success(
          res?.message || 'Mobile number verified successfully.',
          'Success'
        );

        const verifiedMobile = String(
          this.participantForm.get('contactNumber')?.value || ''
        ).trim();
        this.fetchExistingTraineesByMobile(verifiedMobile);
      },
      error: (err) => {
        this.isVerifyingOtp = false;
        this.toastr.error(
          err?.error?.message || 'Invalid OTP. Please try again.',
          'Error'
        );
      },
    });
  }

  selectExistingTrainee(record: any): void {
    this.showExistingTraineeDialog = false;
    this.isExistingRecordReady = true;
    this.updateFormLockState();
    this.applyParticipantData(record);
    this.toastr.info('Details populated. Please review and submit.');
  }

  continueWithoutSelection(): void {
    this.showExistingTraineeDialog = false;
    this.isExistingRecordReady = true;
    this.updateFormLockState();
  }

  reopenExistingTraineeDialog(): void {
    if (this.existingTrainees.length > 0) {
      this.showExistingTraineeDialog = true;
    }
  }

  formatDisplayDate(dob: string | Date | null | undefined): string {
    const isoDate = this.formatDateForInput(dob);
    if (!isoDate) {
      return '-';
    }
    const [year, month, day] = isoDate.split('-');
    return year && month && day ? `${day}/${month}/${year}` : isoDate;
  }

  changeContactNumber(): void {
    this.resetForm();
  }

  patchParticipant(participant: Participant, fallbackPrefix = 'Mr'): void {
    this.resetForm();
    this.applyParticipantData(participant, fallbackPrefix);
  }

  submitForm(): void {
    if (this.isFormLocked) {
      this.participantForm.get('contactNumber')?.markAsTouched();
      this.toastr.error('Please verify your contact number first.');
      return;
    }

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
      registrationToken: this.registrationToken,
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
    if (this.isFormLocked) {
      if (input) {
        input.value = '';
      }
      return;
    }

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

    this.photoError = '';
    this.showImageCropper = false;
    this.cropperInputFile = null;
    this.uploadPhotoFile(croppedFile, event.previewUrl);
  }

  openCameraModal(): void {
    if (this.isFormLocked || this.isUploadingPhoto) {
      return;
    }

    if (this.requireContactVerification && !this.registrationToken) {
      this.toastr.error('Please verify your contact number first.', 'Error');
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      this.cameraInput?.nativeElement?.click();
      return;
    }

    this.photoError = '';
    this.cameraError = '';
    this.capturedSelfiePreview = null;
    this.capturedSelfieFile = null;
    this.cameraFacingMode = 'user';
    this.showCameraModal = true;
    this.startCameraStream();
  }

  closeCameraModal(): void {
    this.showCameraModal = false;
    this.isStartingCamera = false;
    this.cameraError = '';
    this.capturedSelfiePreview = null;
    this.capturedSelfieFile = null;
    this.stopCameraStream();
  }

  switchCamera(): void {
    if (this.isStartingCamera) {
      return;
    }
    this.cameraFacingMode =
      this.cameraFacingMode === 'user' ? 'environment' : 'user';
    this.capturedSelfiePreview = null;
    this.capturedSelfieFile = null;
    this.startCameraStream();
  }

  captureSelfie(): void {
    const video = this.cameraVideo?.nativeElement;
    if (!video || !video.videoWidth || !video.videoHeight) {
      this.cameraError = 'Camera is not ready yet. Please wait a moment.';
      return;
    }

    const sourceSize = Math.min(video.videoWidth, video.videoHeight);
    const sx = Math.round((video.videoWidth - sourceSize) / 2);
    const sy = Math.round((video.videoHeight - sourceSize) / 2);
    const targetSize = Math.min(sourceSize, 800);

    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.cameraError = 'Unable to capture image. Please try again.';
      return;
    }

    ctx.drawImage(
      video,
      sx,
      sy,
      sourceSize,
      sourceSize,
      0,
      0,
      targetSize,
      targetSize
    );
    const previewUrl = canvas.toDataURL('image/jpeg', 0.9);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          this.cameraError = 'Unable to capture image. Please try again.';
          return;
        }
        this.capturedSelfieFile = new File(
          [blob],
          `trainee-selfie-${Date.now()}.jpg`,
          { type: 'image/jpeg' }
        );
        this.capturedSelfiePreview = previewUrl;
        this.cameraError = '';
        this.stopCameraStream();
      },
      'image/jpeg',
      0.9
    );
  }

  retakeSelfie(): void {
    this.capturedSelfiePreview = null;
    this.capturedSelfieFile = null;
    this.cameraError = '';
    this.startCameraStream();
  }

  uploadCapturedSelfie(): void {
    if (!this.capturedSelfieFile || !this.capturedSelfiePreview) {
      return;
    }
    const file = this.capturedSelfieFile;
    const previewUrl = this.capturedSelfiePreview;
    this.closeCameraModal();
    this.uploadPhotoFile(file, previewUrl);
  }

  onCameraFileFallback(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    if (this.isFormLocked) {
      if (input) {
        input.value = '';
      }
      return;
    }

    const file = input?.files?.[0] || null;
    if (input) {
      input.value = '';
    }

    if (!file) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      this.photoError = 'Please capture a valid image.';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      this.photoError = 'Captured image size should not exceed 5MB.';
      return;
    }

    this.photoError = '';
    const reader = new FileReader();
    reader.onload = () => {
      const previewUrl = typeof reader.result === 'string' ? reader.result : '';
      this.uploadPhotoFile(file, previewUrl);
    };
    reader.readAsDataURL(file);
  }

  private async startCameraStream(): Promise<void> {
    this.stopCameraStream();
    this.isStartingCamera = true;
    this.cameraError = '';

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: this.cameraFacingMode },
          width: { ideal: 720 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      if (!this.showCameraModal) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      this.cameraStream = stream;
      this.isStartingCamera = false;

      setTimeout(() => {
        const video = this.cameraVideo?.nativeElement;
        if (video && this.cameraStream) {
          video.srcObject = this.cameraStream;
          video.play().catch(() => {});
        }
      }, 0);
    } catch (err: any) {
      this.isStartingCamera = false;
      const errName = err?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        this.cameraError =
          'Camera permission was denied. Please allow camera access or use Upload Photo.';
      } else if (
        errName === 'NotFoundError' ||
        errName === 'DevicesNotFoundError'
      ) {
        this.cameraError =
          'No camera detected on this device. Please use Upload Photo instead.';
      } else {
        this.cameraError =
          'Unable to start camera. Please try Upload Photo instead.';
      }
    }
  }

  private stopCameraStream(): void {
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach((track) => track.stop());
      this.cameraStream = null;
    }
    const video = this.cameraVideo?.nativeElement;
    if (video) {
      video.srcObject = null;
    }
  }

  private uploadPhotoFile(file: File, previewUrl: string): void {
    if (this.requireContactVerification && !this.registrationToken) {
      this.toastr.error('Please verify your contact number first.', 'Error');
      return;
    }

    if (previewUrl) {
      this.photoPreview = previewUrl;
    }
    this.setUploadingPhoto(true);

    const upload$ = this.requireContactVerification
      ? this.trainingService.uploadRegistrationPhoto(
          file,
          this.registrationToken!,
          'trainee'
        )
      : this.trainingService.uploadTraineeImage(file, 'trainee');

    upload$.subscribe({
      next: (response: any) => {
        this.setUploadingPhoto(false);
        this.toastr.success('Image uploaded successfully!', 'Success');
        this.photoId = response?.data?.photoId ?? response?.photoId ?? null;
      },
      error: (err) => {
        this.setUploadingPhoto(false);
        this.toastr.error(
          err?.error?.message || 'Failed to upload trainee image. Try again !',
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

  private resetVerificationState(): void {
    this.isSendingOtp = false;
    this.isVerifyingOtp = false;
    this.isCheckingExistingTrainees = false;
    this.otpSent = false;
    this.isContactVerified = false;
    this.isExistingRecordReady = false;
    this.showExistingTraineeDialog = false;
    this.existingTrainees = [];
    this.otpReferenceId = null;
    this.registrationToken = null;
    this.otpControl.reset('');
    this.clearResendCooldown();
  }

  private fetchExistingTraineesByMobile(mobileNo: string): void {
    this.isCheckingExistingTrainees = true;
    this.isExistingRecordReady = false;
    this.updateFormLockState();

    this.trainingService
      .getTraineesByMobile(mobileNo, this.registrationToken)
      .subscribe({
      next: (res: any) => {
        this.isCheckingExistingTrainees = false;
        const records = Array.isArray(res)
          ? res
          : Array.isArray(res?.data)
            ? res.data
            : [];

        if (records.length > 0) {
          this.existingTrainees = records;
          this.showExistingTraineeDialog = true;
          return;
        }

        this.existingTrainees = [];
        this.showExistingTraineeDialog = false;
        this.isExistingRecordReady = true;
        this.updateFormLockState();
      },
      error: (err) => {
        this.isCheckingExistingTrainees = false;
        this.existingTrainees = [];
        this.showExistingTraineeDialog = false;
        this.isExistingRecordReady = true;
        this.updateFormLockState();
        if (err?.status !== 404) {
          this.toastr.warning(
            'Unable to check existing records. Please fill the form manually.'
          );
        }
      },
    });
  }

  private applyParticipantData(data: any, fallbackPrefix = 'Mr'): void {
    const { prefix, name } = this.extractPrefixAndName(
      data?.name || '',
      fallbackPrefix
    );
    const formattedDob = this.formatDateForInput(data?.dob);
    const inferredMaritalStatus = this.inferMaritalStatus(data);
    const currentContact = this.participantForm.get('contactNumber')?.value;

    this.participantForm.patchValue({
      prefix,
      name,
      age: data?.age ?? '',
      dob: formattedDob,
      gender: data?.gender ?? '',
      maritalStatus: inferredMaritalStatus,
      contactNumber: data?.contactNumber || currentContact || '',
      fatherName: data?.husbandName || data?.fatherName || '',
      category: data?.category ?? '',
      educationalQualification: data?.educationalQualification ?? '',
      recommendedBy: data?.recommendedBy ?? '',
      email:
        data?.email && String(data.email).includes('xxxx')
          ? 'user@example.com'
          : data?.email || '',
      address: data?.traineeAddress ?? data?.address ?? '',
    });

    this.photoPreview = null;
    this.photoId = data?.photoId ?? null;
    if (this.photoId != null) {
      this.loadPhoto(this.photoId);
    }
  }

  private formatDateForInput(dob: string | Date | null | undefined): string {
    if (!dob) {
      return '';
    }
    if (typeof dob === 'string') {
      const trimmed = dob.trim();
      if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
        return trimmed.slice(0, 10);
      }
      const parsed = new Date(trimmed);
      return Number.isNaN(parsed.getTime())
        ? ''
        : parsed.toISOString().slice(0, 10);
    }
    if (dob instanceof Date && !Number.isNaN(dob.getTime())) {
      return dob.toISOString().slice(0, 10);
    }
    return '';
  }

  private updateFormLockState(): void {
    const contactControl = this.participantForm.get('contactNumber');

    if (!this.requireContactVerification) {
      contactControl?.enable({ emitEvent: false });
      for (const controlName of this.gatedControlNames) {
        this.participantForm.get(controlName)?.enable({ emitEvent: false });
      }
      return;
    }

    if (this.isContactVerified) {
      contactControl?.disable({ emitEvent: false });
      for (const controlName of this.gatedControlNames) {
        const control = this.participantForm.get(controlName);
        if (this.isExistingRecordReady) {
          control?.enable({ emitEvent: false });
        } else {
          control?.disable({ emitEvent: false });
        }
      }
      return;
    }

    if (this.otpSent) {
      contactControl?.disable({ emitEvent: false });
    } else {
      contactControl?.enable({ emitEvent: false });
    }

    for (const controlName of this.gatedControlNames) {
      this.participantForm.get(controlName)?.disable({ emitEvent: false });
    }
  }

  private startResendCooldown(): void {
    this.clearResendCooldown();
    this.resendCooldown = 30;
    this.resendTimerId = setInterval(() => {
      if (this.resendCooldown > 0) {
        this.resendCooldown--;
      } else {
        this.clearResendCooldown();
      }
    }, 1000);
  }

  private clearResendCooldown(): void {
    if (this.resendTimerId) {
      clearInterval(this.resendTimerId);
      this.resendTimerId = undefined;
    }
    this.resendCooldown = 0;
  }

  private inferMaritalStatus(data: any): string {
    const rawStatus = String(data?.maritalStatus || '').trim().toLowerCase();
    if (rawStatus === 'married') {
      return 'Married';
    }
    if (rawStatus === 'unmarried') {
      return 'Unmarried';
    }

    const gender = String(data?.gender || '').trim().toLowerCase();
    if (gender !== 'female') {
      return '';
    }

    const hasHusbandName = Boolean(String(data?.husbandName || '').trim());
    if (hasHusbandName) {
      return 'Married';
    }

    const hasFatherName = Boolean(String(data?.fatherName || '').trim());
    return hasFatherName ? 'Unmarried' : '';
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
