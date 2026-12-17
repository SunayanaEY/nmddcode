import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../services/auth.service';
import {
  GrievanceItem,
  GrievanceFilterParams,
  GrievanceSummaryStats,
  GrievanceAttachment,
  GrievanceCategoryItem,
  GrievanceStatus,
} from '../models/grievance.model';

export function extractBackendErrorMessage(err: any): string {
  if (!err) return 'An unexpected error occurred.';

  const fieldErrors = err.error?.data;
  if (fieldErrors && typeof fieldErrors === 'object' && !Array.isArray(fieldErrors)) {
    const messages = Object.values(fieldErrors)
      .map((v) => String(v || '').trim())
      .filter(Boolean);
    if (messages.length > 0) {
      return messages.join(', ');
    }
  }

  if (typeof err.error?.data === 'string' && err.error.data.trim()) {
    return err.error.data;
  }
  if (Array.isArray(err.error?.data) && err.error.data.length > 0) {
    return err.error.data.join(', ');
  }
  if (typeof err.error?.message === 'string' && err.error.message.trim()) {
    return err.error.message;
  }
  if (typeof err.error === 'string' && err.error.trim()) {
    return err.error;
  }
  if (err.status === 403) {
    return 'You do not have permission to perform this action.';
  }
  if (err.status === 404) {
    return 'Requested grievance or attachment was not found.';
  }
  if (err.status === 0) {
    return 'Unable to connect to the server. Please check your network connection.';
  }
  if (typeof err.message === 'string' && err.message.trim()) {
    return err.message;
  }
  return 'An unexpected error occurred.';
}

@Injectable({
  providedIn: 'root',
})
export class GrievanceService {
  constructor(private http: HttpClient, private authService: AuthService) {}

  private get apiRoot(): string {
    const api = environment?.apiUrl || '';
    return api.endsWith('/') ? api : `${api}/`;
  }

  private get baseApiUrl(): string {
    return `${this.apiRoot}grievances`;
  }

  private getAuthHeaders(): HttpHeaders {
    let token = this.authService.getUser()?.authData || '';
    if (!token) {
      try {
        const rawUser = sessionStorage.getItem('user');
        if (rawUser) {
          token = JSON.parse(rawUser)?.authData || '';
        }
      } catch {
        token = '';
      }
    }
    let headers = new HttpHeaders();
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  }

  resolveAttachmentUrl(url: string): string {
    if (!url || url === '#') return '#';
    if (/^https?:\/\//i.test(url) || url.startsWith('blob:') || url.startsWith('data:')) {
      return url;
    }
    let cleanPath = url.startsWith('/') ? url.slice(1) : url;
    if (this.apiRoot.toLowerCase().endsWith('/api/') && cleanPath.toLowerCase().startsWith('api/')) {
      cleanPath = cleanPath.slice(4);
    }
    return `${this.apiRoot}${cleanPath}`;
  }

  private mapBackendStatusToFrontend(status: string): GrievanceStatus {
    if (!status) return 'Pending';
    const s = String(status).trim().toUpperCase();
    if (s === 'RESOLVED') return 'Resolved';
    if (s === 'CLOSED') return 'Closed';
    return 'Pending';
  }

  private mapFrontendStatusToBackend(status: string): string {
    if (!status) return 'PENDING';
    const s = String(status).trim().toUpperCase();
    if (s === 'RESOLVED') return 'RESOLVED';
    if (s === 'CLOSED') return 'CLOSED';
    return 'PENDING';
  }

  private formatFileSize(bytes: number): string {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  // ==========================================
  // 1. GET /grievances/categories
  // ==========================================
  getCategories(): Observable<GrievanceCategoryItem[]> {
    const url = `${this.baseApiUrl}/categories`;
    return this.http.get<any>(url, { headers: this.getAuthHeaders() }).pipe(
      map((res) => {
        const data = res?.data !== undefined ? res.data : res;
        if (Array.isArray(data)) {
          return data.map((c: any, idx: number) =>
            typeof c === 'string'
              ? { id: idx + 1, name: c }
              : { id: Number(c.id || idx + 1), name: String(c.name || c) }
          );
        }
        return [];
      })
    );
  }

  getCategoryObjects(): Observable<GrievanceCategoryItem[]> {
    return this.getCategories();
  }

  // ==========================================
  // 2. POST /grievances/attachments/upload
  // ==========================================
  uploadAttachment(file: File): Observable<{ attachment: GrievanceAttachment; message: string }> {
    const url = `${this.baseApiUrl}/attachments/upload`;
    const formData = new FormData();
    formData.append('file', file);

    return this.http.post<any>(url, formData, { headers: this.getAuthHeaders() }).pipe(
      map((res) => {
        const data = res?.data !== undefined ? res.data : res;
        const resolvedUrl = this.resolveAttachmentUrl(data?.url || '');
        const attachment: GrievanceAttachment = {
          id: String(data?.id || ''),
          fileName: data?.fileName || file.name,
          fileSize: data?.fileSize || this.formatFileSize(file.size),
          fileType: data?.fileType || file.type,
          url: resolvedUrl,
          previewUrl:
            resolvedUrl &&
            resolvedUrl !== '#' &&
            (/\.(png|jpe?g)$/i.test(data?.fileName || file.name) ||
              String(data?.fileType || file.type).startsWith('image/'))
              ? resolvedUrl
              : undefined,
        };
        const message = res?.message || 'File uploaded successfully.';
        return { attachment, message };
      })
    );
  }

  // ==========================================
  // 3. GET /grievances/attachments/{id}/file
  // Authenticated file download / preview
  // ==========================================
  fetchAttachmentBlob(attachmentUrl: string): Observable<Blob> {
    const fullUrl = this.resolveAttachmentUrl(attachmentUrl);
    return this.http.get(fullUrl, {
      headers: this.getAuthHeaders(),
      responseType: 'blob',
    });
  }

  // ==========================================
  // 4. POST /grievances
  // ==========================================
  createGrievance(payload: {
    categoryId: number;
    subject: string;
    description: string;
    attachmentIds?: number[];
  }): Observable<{ item: GrievanceItem; message: string }> {
    const url = `${this.baseApiUrl}`;
    const body = {
      categoryId: payload.categoryId,
      subject: payload.subject,
      description: payload.description,
      attachmentIds:
        payload.attachmentIds && payload.attachmentIds.length > 0 ? payload.attachmentIds : undefined,
    };

    return this.http.post<any>(url, body, { headers: this.getAuthHeaders() }).pipe(
      map((res) => {
        const data = res?.data !== undefined ? res.data : res;
        const item = this.mapBackendItemToGrievance(data);
        const message = res?.message || 'Grievance submitted successfully.';
        return { item, message };
      })
    );
  }

  // ==========================================
  // 5. GET /grievances
  // ==========================================
  getGrievances(
    filters: GrievanceFilterParams = {}
  ): Observable<{ total: number; page: number; pageSize: number; data: GrievanceItem[] }> {
    const url = `${this.baseApiUrl}`;
    let params = new HttpParams();

    if (filters.search && filters.search.trim()) {
      params = params.set('search', filters.search.trim());
    }
    if (
      filters.category &&
      filters.category !== '0' &&
      filters.category !== 'All' &&
      filters.category !== 'All Categories'
    ) {
      const catId = Number(filters.category);
      if (!isNaN(catId) && catId > 0) {
        params = params.set('categoryId', catId.toString());
      }
    }
    if (filters.status && filters.status !== 'All' && filters.status !== 'All Status') {
      params = params.set('status', this.mapFrontendStatusToBackend(filters.status));
    }
    if (filters.organisation && filters.organisation !== 'All') {
      params = params.set('organisation', filters.organisation);
    }
    if (filters.startDate) {
      params = params.set('startDate', filters.startDate);
    }
    if (filters.endDate) {
      params = params.set('endDate', filters.endDate);
    }

    const page = Math.max(1, Number(filters.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(filters.pageSize || 10)));
    params = params.set('page', page.toString());
    params = params.set('pageSize', pageSize.toString());

    return this.http.get<any>(url, { headers: this.getAuthHeaders(), params }).pipe(
      map((res) => {
        const responseData = res?.data !== undefined ? res.data : res;
        const rawList = Array.isArray(responseData)
          ? responseData
          : Array.isArray(responseData?.data)
          ? responseData.data
          : [];
        const total =
          typeof responseData?.total === 'number'
            ? responseData.total
            : typeof res?.total === 'number'
            ? res.total
            : rawList.length;

        return {
          total,
          page: responseData?.page || page,
          pageSize: responseData?.pageSize || pageSize,
          data: rawList.map((item: any) => this.mapBackendItemToGrievance(item)),
        };
      })
    );
  }

  // ==========================================
  // 6. GET /grievances/stats
  // ==========================================
  getSummaryStats(): Observable<GrievanceSummaryStats> {
    const url = `${this.baseApiUrl}/stats`;
    return this.http.get<any>(url, { headers: this.getAuthHeaders() }).pipe(
      map((res) => {
        const data = res?.data !== undefined ? res.data : res;
        return {
          total: data?.total || 0,
          unread: 0,
          pending: data?.pending || 0,
          resolved: data?.resolved || 0,
          closed: data?.closed || 0,
        };
      })
    );
  }

  // ==========================================
  // 7. GET /grievances/{id}
  // ==========================================
  getGrievanceById(id: string): Observable<GrievanceItem | undefined> {
    const url = `${this.baseApiUrl}/${encodeURIComponent(id)}`;
    return this.http.get<any>(url, { headers: this.getAuthHeaders() }).pipe(
      map((res) => {
        const item = res?.data !== undefined ? res.data : res;
        if (item && item.id) {
          return this.mapBackendItemToGrievance(item);
        }
        return undefined;
      })
    );
  }

  // ==========================================
  // 8. PUT /grievances/{id}/status
  // ==========================================
  updateGrievanceStatus(
    id: string,
    status: string,
    adminRemarks?: string
  ): Observable<{ item: GrievanceItem | null; message: string }> {
    const url = `${this.baseApiUrl}/${encodeURIComponent(id)}/status`;
    const body: { status: string; adminRemarks?: string } = {
      status: this.mapFrontendStatusToBackend(status),
    };
    if (adminRemarks !== undefined) {
      body.adminRemarks = adminRemarks;
    }

    return this.http.put<any>(url, body, { headers: this.getAuthHeaders() }).pipe(
      map((res) => {
        const data = res?.data !== undefined ? res.data : res;
        const item = data && data.id ? this.mapBackendItemToGrievance(data) : null;
        const message = res?.message || `Grievance status updated to "${status}".`;
        return { item, message };
      })
    );
  }

  markAsRead(_id: string): Observable<void> {
    return of(undefined);
  }

  private mapBackendItemToGrievance(item: any): GrievanceItem {
    if (!item) return {} as GrievanceItem;

    const attachments: GrievanceAttachment[] = Array.isArray(item.attachments)
      ? item.attachments.map((att: any) => {
          const rawUrl = att.url || att.fileUrl || att.path || '#';
          const fileUrl = this.resolveAttachmentUrl(rawUrl);
          const fileName = att.fileName || att.name || 'Attachment';
          const isImage =
            /\.(png|jpe?g)$/i.test(fileName) ||
            String(att.fileType || '').startsWith('image/');
          return {
            id: String(att.id || ''),
            fileName,
            fileSize: att.fileSize || '',
            fileType: att.fileType || '',
            url: fileUrl,
            previewUrl: fileUrl && fileUrl !== '#' && isImage ? fileUrl : undefined,
          };
        })
      : [];

    const raiserType = item.raiserType || item.submittedByRole || '';

    return {
      id: item.id || '',
      category: item.category || '',
      subject: item.subject || '',
      description: item.description || '',
      status: this.mapBackendStatusToFrontend(item.status),
      priority: item.priority || 'Normal',
      submittedBy: item.submittedBy || '',
      submittedByRole: raiserType,
      raiserType,
      mobileNumber: item.mobileNumber || '',
      organisation: item.organisation || '',
      location: item.location || '',
      submittedOn: item.submittedOn || '',
      lastUpdated: item.lastUpdated || item.submittedOn || '',
      isRead: item.isRead ?? true,
      assignedTo: item.assignedTo || 'Support Admin',
      expectedResolution: item.expectedResolution || '',
      adminRemarks: item.adminRemarks || '',
      attachments,
      responses: item.responses || [],
      timeline: item.timeline || [],
      similarIssuesCount: item.similarIssuesCount || 0,
      userHistoryCount: item.userHistoryCount || 0,
      organisationIssuesCount: item.organisationIssuesCount || 0,
    };
  }
}
