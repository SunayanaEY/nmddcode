export interface LoginResponse {
  data: {
    role: number;
    authData: string;
    id: number;
    email: string;
    username: string;
  };
  message: string;
  status: number;
}

export interface TrainingsList{
  id: number;
  trainingTitle: string;
  scheme: string;
  trainingInstituteName:string;
  trainerName: string;
  venueState: string;
  venueDistrict: string;
  venueBlock: string;
  startDate: string;
  endDate: string;
  duration: string;
  trainingDescription: string;
  modeOfTraining: string;
  status: string;
  location: string;
  trainingScheduleDetail?: string;
}

export interface TraineeDetails{
  id: number;
  name: string;
  gender: string;
  age:string;
  contactNumber: string;
  aadharMasked: string;
  email: string;
  status: string;
  trainingId: string;
  uin: string;
  trainingInstituteId:string;
}
export interface PhotoUploadResponse {
  success: boolean;
  message: string;
  data: {
    photoId: number;
  };
}

export interface Participant {
  name: string;
  age: number;
  gender: string;
  contactNumber: string;
  maritalStatus: string;
  fatherName: string | null;
  husbandName?: string | null;
  email: string;
  dob: Date | string;
  category?: string;
  educationalQualification?: string;
  recommendedBy?: string;
  photoId?: number | null;
  address?: string;
}


