import { ApiRequestError, apiClient, authApi } from "./api-client";

export interface UserPreferences {
  currency: string;
  timezone: string;
  locale: string;
  weekStartsOn: number;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  emailVerifiedAt: boolean;
  status: string;
  createdAt: string;
  updatedAt: string;
  preferences?: UserPreferences;
}

export interface UserSession {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string;
  revokedAt: string | null;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface RevokeAllSessionsResponse {
  message: string;
  revokedCount: number;
}

interface UserSessionsResponse {
  sessions: UserSession[];
}

function isIncorrectCurrentPassword(error: ApiRequestError): boolean {
  return error.message.toLowerCase().includes("current password is incorrect");
}

async function changePasswordWithSessionRecovery(
  input: ChangePasswordInput,
): Promise<{ message: string }> {
  const request = () =>
    apiClient.patch<{ message: string }>("users/me/password", input, {
      skipRefresh: true,
    });

  try {
    return await request();
  } catch (error) {
    if (!(error instanceof ApiRequestError) || error.status !== 401) {
      throw error;
    }

    // An incorrect current password is a business validation failure,
    // not an expired access-token condition.
    if (isIncorrectCurrentPassword(error)) {
      throw error;
    }

    // Recover only when the access token is likely expired.
    // The retry is performed exactly once without automatic refresh.
    const refreshed = await authApi.refresh();

    if (!refreshed) {
      throw error;
    }

    return request();
  }
}

export const usersApi = {
  getProfile(): Promise<UserProfile> {
    return apiClient.get<UserProfile>("users/me");
  },

  updateProfile(input: {
    name?: string;
    email?: string;
  }): Promise<UserProfile> {
    return apiClient.patch<UserProfile>("users/me", input);
  },

  getPreferences(): Promise<UserPreferences> {
    return apiClient.get<UserPreferences>("users/me/preferences");
  },

  updatePreferences(input: Partial<UserPreferences>): Promise<UserPreferences> {
    return apiClient.patch<UserPreferences>("users/me/preferences", input);
  },

  changePassword(input: ChangePasswordInput): Promise<{ message: string }> {
    return changePasswordWithSessionRecovery(input);
  },

  async getSessions(): Promise<UserSession[]> {
    const response =
      await apiClient.get<UserSessionsResponse>("users/me/sessions");

    const now = Date.now();

    return (response.sessions ?? []).filter((session) => {
      if (session.revokedAt) {
        return false;
      }

      const expirationTime = new Date(session.expiresAt).getTime();

      return Number.isFinite(expirationTime) && expirationTime > now;
    });
  },

  revokeSession(sessionId: string): Promise<{ message: string }> {
    return apiClient.delete<{ message: string }>(
      `users/me/sessions/${encodeURIComponent(sessionId)}`,
    );
  },

  revokeAllSessions(): Promise<RevokeAllSessionsResponse> {
    return apiClient.delete<RevokeAllSessionsResponse>("users/me/sessions");
  },
};
