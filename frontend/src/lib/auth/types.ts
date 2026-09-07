export type AuthUser = {
  id: number;
  name: string;
  email: string;
  office_id: number | null;
  auth_status: string;
};

export type SessionPayload = {
  guard: string;
  user: AuthUser;
  permissions: string[];
};
