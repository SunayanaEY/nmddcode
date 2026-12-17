import { Routes } from '@angular/router';
import { RoleGuard } from '../../guards/role.guard';
import { RaiseGrievanceComponent } from './components/raise-grievance/raise-grievance.component';
import { MyGrievancesComponent } from './components/my-grievances/my-grievances.component';
import { GrievanceDetailsComponent } from './components/grievance-details/grievance-details.component';
import { AllGrievancesComponent } from './components/all-grievances/all-grievances.component';

export const ISSUE_ESCALATION_ROUTES: Routes = [
  {
    path: 'raise-grievance',
    component: RaiseGrievanceComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [3, 4, 5, 6] },
  },
  {
    path: 'my-grievances',
    component: MyGrievancesComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [3, 4, 5, 6] },
  },
  {
    path: 'my-grievances/:id',
    component: GrievanceDetailsComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [3, 4, 5, 6] },
  },
  {
    path: 'all-grievances',
    component: AllGrievancesComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [1] },
  },
  {
    path: 'all-grievances/:id',
    component: GrievanceDetailsComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [1] },
  },
  {
    path: 'grievance-details/:id',
    component: GrievanceDetailsComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [1, 3, 4, 5, 6] },
  },
];
