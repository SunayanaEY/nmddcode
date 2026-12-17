export type GrievanceStatus =
  | 'Pending'
  | 'Resolved'
  | 'Closed';

export interface GrievanceCategoryItem {
  id: number;
  name: string;
}

export type GrievancePriority = 'Normal' | 'High' | 'Critical';

export type GrievanceCategory = string;

export interface GrievanceAttachment {
  id: string;
  fileName: string;
  fileSize: string;
  fileType: string;
  url: string;
  previewUrl?: string;
}

export interface ResponseMessage {
  id: string;
  senderName: string;
  senderRole: string;
  avatarInitial: string;
  message: string;
  timestamp: string;
  isUser: boolean;
}

export interface TimelineStep {
  title: string;
  timestamp: string;
  description: string;
  statusKey: string;
  completed: boolean;
  active: boolean;
}

export interface GrievanceItem {
  id: string;
  category: GrievanceCategory;
  subject: string;
  description: string;
  status: GrievanceStatus;
  priority: GrievancePriority;
  submittedBy: string;
  submittedByRole: string;
  raiserType?: string;
  mobileNumber: string;
  organisation: string;
  location: string;
  submittedOn: string;
  lastUpdated: string;
  isRead: boolean;
  assignedTo: string;
  expectedResolution: string;
  adminRemarks?: string;
  attachments: GrievanceAttachment[];
  responses: ResponseMessage[];
  timeline: TimelineStep[];
  similarIssuesCount: number;
  userHistoryCount: number;
  organisationIssuesCount: number;
}

export interface GrievanceFilterParams {
  search?: string;
  category?: string;
  status?: string;
  assignedTo?: string;
  organisation?: string;
  startDate?: string;
  endDate?: string;
  roleId?: number;
  page?: number;
  pageSize?: number;
}

export interface GrievanceSummaryStats {
  total: number;
  unread: number;
  pending: number;
  resolved: number;
  closed: number;
}
