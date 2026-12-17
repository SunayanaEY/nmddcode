import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';

export interface ModalConfig {
  title: string;
  subtitle?: string;
  message?: string;
  errors?: string[];
  type: 'success' | 'confirm' | 'status-update' | 'info-request' | 'attachment' | 'validation' | 'error' | 'failure';
  confirmText?: string;
  cancelText?: string;
  hideCancelBtn?: boolean;
  iconClass?: string;
  showCommentField?: boolean;
  commentLabel?: string;
  commentPlaceholder?: string;
  data?: any;
}

@Component({
  selector: 'app-action-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule],
  templateUrl: './action-modal.component.html',
  styleUrls: ['./action-modal.component.css'],
})
export class ActionModalComponent implements OnChanges {
  @Input() isOpen: boolean = false;
  @Input() config: ModalConfig = {
    title: 'Confirm Action',
    type: 'confirm',
    confirmText: 'Confirm',
    cancelText: 'Cancel',
  };

  @Output() confirm = new EventEmitter<{ comment?: string; data?: any }>();
  @Output() cancel = new EventEmitter<void>();

  commentValue: string = '';
  statusSelect: string = 'Pending';
  prioritySelect: string = 'High';
  isProcessing: boolean = false;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['config'] || changes['isOpen']) {
      this.isProcessing = false;
      if (this.isOpen && this.config?.type === 'status-update') {
        this.statusSelect = this.config.data?.status || 'Pending';
        this.commentValue = this.config.data?.adminRemarks || '';
      } else if (changes['isOpen'] && this.isOpen) {
        this.commentValue = '';
      }
    }
  }

  get hasBodyContent(): boolean {
    if (!this.config) return false;
    if (this.config.subtitle && this.config.subtitle.trim().length > 0) return true;
    if (this.config.type === 'status-update') return true;
    if (this.config.message && this.config.message.trim().length > 0) return true;
    if (this.config.errors && this.config.errors.length > 0) return true;
    if (this.config.showCommentField || this.config.type === 'info-request') return true;
    if (this.config.type === 'success' && !this.config.message) return true;
    if (
      (this.config.type === 'failure' || this.config.type === 'error') &&
      !this.config.message &&
      (!this.config.errors || this.config.errors.length === 0)
    ) return true;
    return false;
  }

  closeModal(): void {
    if (this.isProcessing) return;
    this.cancel.emit();
  }

  onConfirm(): void {
    const emittedData =
      this.config.type === 'status-update'
        ? {
            ...(this.config.data || {}),
            status: this.statusSelect,
            priority: this.prioritySelect,
          }
        : this.config.data;

    if (this.config.type === 'validation' || this.config.type === 'error' || this.config.type === 'failure' || this.config.type === 'success') {
      this.confirm.emit({
        comment: this.commentValue,
        data: emittedData,
      });
      this.commentValue = '';
      return;
    }

    this.isProcessing = true;
    setTimeout(() => {
      this.isProcessing = false;
      this.confirm.emit({
        comment: this.commentValue,
        data: emittedData,
      });
      this.commentValue = '';
    }, 300);
  }

  getDefaultIcon(type: string): string {
    switch (type) {
      case 'success':
        return 'fa-solid fa-circle-check';
      case 'validation':
        return 'fa-solid fa-triangle-exclamation';
      case 'error':
      case 'failure':
        return 'fa-solid fa-circle-xmark';
      case 'status-update':
        return 'fa-solid fa-pen-to-square';
      case 'info-request':
        return 'fa-solid fa-comment-dots';
      default:
        return 'fa-solid fa-circle-info';
    }
  }
}
