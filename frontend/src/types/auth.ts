export interface AdminIdentity {
  id: string;
  email: string;
}

export interface AdminMeResponse {
  admin: AdminIdentity;
}

export interface AdminLoginResponse {
  admin: AdminIdentity;
}
