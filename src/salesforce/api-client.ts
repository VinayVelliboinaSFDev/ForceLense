import { getTokens, getClientConfig } from '../auth/token-store';
import { refreshAccessToken } from '../auth/oauth';
import {
  QueryResult,
  SObjectDescribe,
  UserRecord,
  CompositeSubRequest,
  CompositeSubResponse,
  CompositeResponse,
  GlobalSObjectSummary,
  UiApiPicklistValuesResponse,
  CompositeGraphRequest,
  CompositeGraphResponse,
  CompositeCollectionDeleteResult,
} from './types';
import { TargetUser } from '../types';

export class SalesforceApiClient {
  private static instance: SalesforceApiClient;

  public static getInstance(): SalesforceApiClient {
    if (!SalesforceApiClient.instance) {
      SalesforceApiClient.instance = new SalesforceApiClient();
    }
    return SalesforceApiClient.instance;
  }

  private async getAuthContext(): Promise<{ accessToken: string; instanceUrl: string; apiVersion: string }> {
    const tokens = await getTokens();
    if (!tokens || !tokens.accessToken) {
      throw new Error('Not connected to Salesforce. Please connect your org.');
    }
    const clientConfig = await getClientConfig();
    const apiVersion = clientConfig.apiVersion || 'v60.0';

    return {
      accessToken: tokens.accessToken,
      instanceUrl: tokens.instanceUrl.replace(/\/+$/, ''),
      apiVersion,
    };
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
    retryCount = 0
  ): Promise<T> {
    const { accessToken, instanceUrl } = await this.getAuthContext();
    const url = endpoint.startsWith('http') ? endpoint : `${instanceUrl}${endpoint}`;

    const headers: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    try {
      const response = await fetch(url, { ...options, headers });

      // Handle token expiration: attempt automatic refresh once
      if (response.status === 401 && retryCount === 0) {
        try {
          await refreshAccessToken();
          return await this.request<T>(endpoint, options, retryCount + 1);
        } catch {
          throw new Error('Salesforce session expired. Please reconnect to your org.');
        }
      }

      // Handle Rate Limiting / Server errors with exponential backoff
      if ((response.status === 429 || response.status >= 500) && retryCount < 2) {
        const backoffMs = Math.pow(2, retryCount) * 1000;
        await new Promise((res) => setTimeout(res, backoffMs));
        return await this.request<T>(endpoint, options, retryCount + 1);
      }

      if (!response.ok) {
        let errorMessage = `Salesforce API Error (${response.status} ${response.statusText})`;
        try {
          const errJson = await response.json();
          if (Array.isArray(errJson) && errJson[0]?.message) {
            errorMessage = errJson[0].message;
          } else if (errJson.message) {
            errorMessage = errJson.message;
          }
        } catch {
          // Keep generic message
        }
        throw new Error(errorMessage);
      }

      if (response.status === 204) {
        return undefined as T;
      }

      const rawText = await response.text();
      if (!rawText) {
        return undefined as T;
      }
      return JSON.parse(rawText) as T;
    } catch (err: unknown) {
      if (err instanceof Error) {
        // Redact any accidental tokens from message
        const sanitized = err.message.replace(/Bearer\s+[a-zA-Z0-9._~!$&'()*+,;=:-]+/gi, 'Bearer [REDACTED]');
        throw new Error(sanitized);
      }
      throw err;
    }
  }

  public async query<T>(soql: string, maxRecords = 2000): Promise<T[]> {
    const { apiVersion } = await this.getAuthContext();
    const encoded = encodeURIComponent(soql);
    let nextUrl: string | undefined = `/services/data/${apiVersion}/query/?q=${encoded}`;
    const allRecords: T[] = [];

    while (nextUrl && allRecords.length < maxRecords) {
      const result: QueryResult<T> = await this.request<QueryResult<T>>(nextUrl);
      if (result.records && Array.isArray(result.records)) {
        allRecords.push(...result.records);
      }
      nextUrl = result.done ? undefined : result.nextRecordsUrl;
    }

    return allRecords;
  }

  public async describeSObject(apiName: string): Promise<SObjectDescribe> {
    const { apiVersion } = await this.getAuthContext();
    return await this.request<SObjectDescribe>(`/services/data/${apiVersion}/sobjects/${apiName}/describe`);
  }

  public async getRecord<T = Record<string, unknown>>(
    apiName: string,
    recordId: string,
    fields: string[] = ['Id', 'Name']
  ): Promise<T> {
    const { apiVersion } = await this.getAuthContext();
    const fieldsParam = encodeURIComponent(fields.join(','));
    return await this.request<T>(
      `/services/data/${apiVersion}/sobjects/${apiName}/${recordId}?fields=${fieldsParam}`
    );
  }

  public async composite<T = unknown>(
    requests: CompositeSubRequest[]
  ): Promise<CompositeSubResponse<T>[]> {
    if (!requests || requests.length === 0) return [];
    const { apiVersion } = await this.getAuthContext();
    const endpoint = `/services/data/${apiVersion}/composite`;
    const payload = {
      allOrNone: false,
      compositeRequest: requests,
    };
    const response = await this.request<CompositeResponse<T>>(endpoint, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return response.compositeResponse || [];
  }

  public async getApiVersion(): Promise<string> {
    const { apiVersion } = await this.getAuthContext();
    return apiVersion;
  }

  public async listSObjects(): Promise<GlobalSObjectSummary[]> {
    const { apiVersion } = await this.getAuthContext();
    const res = await this.request<{ sobjects: GlobalSObjectSummary[] }>(
      `/services/data/${apiVersion}/sobjects`
    );
    return res?.sobjects || [];
  }

  public async toolingQuery<T>(soql: string, maxRecords = 500): Promise<T[]> {
    const { apiVersion } = await this.getAuthContext();
    const encoded = encodeURIComponent(soql);
    let nextUrl: string | undefined = `/services/data/${apiVersion}/tooling/query/?q=${encoded}`;
    const allRecords: T[] = [];

    while (nextUrl && allRecords.length < maxRecords) {
      const result: QueryResult<T> = await this.request<QueryResult<T>>(nextUrl);
      if (result.records && Array.isArray(result.records)) {
        allRecords.push(...result.records);
      }
      nextUrl = result.done ? undefined : result.nextRecordsUrl;
    }

    return allRecords;
  }

  public async getPicklistValues(
    objectApiName: string,
    recordTypeId: string
  ): Promise<UiApiPicklistValuesResponse> {
    const { apiVersion } = await this.getAuthContext();
    return await this.request<UiApiPicklistValuesResponse>(
      `/services/data/${apiVersion}/ui-api/object-info/${encodeURIComponent(objectApiName)}/picklist-values/${encodeURIComponent(recordTypeId)}`
    );
  }

  public async compositeGraph(payload: CompositeGraphRequest): Promise<CompositeGraphResponse> {
    const { apiVersion } = await this.getAuthContext();
    return await this.request<CompositeGraphResponse>(
      `/services/data/${apiVersion}/composite/graph`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  public async updateRecord(
    apiName: string,
    recordId: string,
    body: Record<string, unknown>
  ): Promise<void> {
    const { apiVersion } = await this.getAuthContext();
    await this.request<void>(
      `/services/data/${apiVersion}/sobjects/${encodeURIComponent(apiName)}/${encodeURIComponent(recordId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      }
    );
  }

  public async deleteRecords(
    ids: string[],
    allOrNone = false
  ): Promise<CompositeCollectionDeleteResult[]> {
    if (!ids || ids.length === 0) return [];
    const { apiVersion } = await this.getAuthContext();
    const results: CompositeCollectionDeleteResult[] = [];
    // Salesforce Composite SObject Collections supports up to 200 IDs per request
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      const idsParam = encodeURIComponent(chunk.join(','));
      const chunkRes = await this.request<CompositeCollectionDeleteResult[]>(
        `/services/data/${apiVersion}/composite/sobjects?ids=${idsParam}&allOrNone=${allOrNone}`,
        { method: 'DELETE' }
      );
      if (Array.isArray(chunkRes)) {
        results.push(...chunkRes);
      }
    }
    return results;
  }

  private profileCache = new Map<string, string>();

  private escapeSoqlString(value: string): string {
    return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  }

  private escapeSoqlLike(value: string): string {
    return this.escapeSoqlString(value).replace(/%/g, '\\%').replace(/_/g, '\\_');
  }

  public async getProfileName(profileId: string): Promise<string> {
    if (!profileId) return 'Unknown Profile';
    if (this.profileCache.has(profileId)) {
      return this.profileCache.get(profileId)!;
    }
    const safeId = this.escapeSoqlString(profileId.trim());
    try {
      const records = await this.query<{ Id: string; Name: string }>(
        `SELECT Id, Name FROM Profile WHERE Id = '${safeId}' LIMIT 1`
      );
      if (records && records.length > 0 && records[0].Name) {
        this.profileCache.set(profileId, records[0].Name);
        return records[0].Name;
      }
    } catch {
      // fallback
    }
    return profileId;
  }

  public async searchUsers(searchTerm: string): Promise<TargetUser[]> {
    const rawTerm = searchTerm.trim();
    if (!rawTerm) return [];

    const isId = /^[a-zA-Z0-9]{15,18}$/.test(rawTerm) && rawTerm.startsWith('005');
    const fields = `
      Id, Name, Username, Email, IsActive, ProfileId, Profile.Name, UserRoleId, UserRole.Name,
      UserType, UserPermissionsMarketingUser, UserPermissionsSupportUser
    `;

    let records: UserRecord[] = [];

    if (isId) {
      const safeId = this.escapeSoqlString(rawTerm);
      records = await this.query<UserRecord>(`
        SELECT ${fields}
        FROM User
        WHERE Id = '${safeId}'
        LIMIT 10
      `);
    } else {
      const likeTerm = this.escapeSoqlLike(rawTerm);
      const queries = [
        `
          SELECT ${fields}
          FROM User
          WHERE Name LIKE '%${likeTerm}%'
             OR Username LIKE '%${likeTerm}%'
             OR Email LIKE '%${likeTerm}%'
             OR Alias LIKE '%${likeTerm}%'
          ORDER BY IsActive DESC, Name ASC
          LIMIT 25
        `,
        `
          SELECT ${fields}
          FROM User
          WHERE Name LIKE '%${likeTerm}%'
             OR Username LIKE '%${likeTerm}%'
          ORDER BY IsActive DESC, Name ASC
          LIMIT 25
        `,
        `
          SELECT ${fields}
          FROM User
          WHERE Name LIKE '%${likeTerm}%'
          ORDER BY IsActive DESC, Name ASC
          LIMIT 25
        `,
      ];

      let lastError: unknown = null;
      for (const q of queries) {
        try {
          records = await this.query<UserRecord>(q);
          lastError = null;
          break;
        } catch (err) {
          lastError = err;
        }
      }
      if (lastError) {
        throw lastError;
      }
    }

    return records.map((u) => ({
      id: u.Id,
      name: u.Name,
      username: u.Username,
      email: u.Email,
      isActive: u.IsActive,
      profileId: u.ProfileId,
      profileName: u.Profile?.Name || 'Unknown Profile',
      userRoleId: u.UserRoleId,
      userRoleName: u.UserRole?.Name,
      userType: u.UserType,
      userPermissionsMarketingUser: u.UserPermissionsMarketingUser,
      userPermissionsSupportUser: u.UserPermissionsSupportUser,
    }));
  }

  public async getUserById(userId: string): Promise<TargetUser | null> {
    const safeId = this.escapeSoqlString(userId.trim());
    const soql = `
      SELECT Id, Name, Username, Email, IsActive, ProfileId, Profile.Name, UserRoleId, UserRole.Name,
             UserType, UserPermissionsMarketingUser, UserPermissionsSupportUser
      FROM User
      WHERE Id = '${safeId}'
      LIMIT 1
    `;
    const records = await this.query<UserRecord>(soql);
    if (!records || records.length === 0) return null;
    const u = records[0];
    return {
      id: u.Id,
      name: u.Name,
      username: u.Username,
      email: u.Email,
      isActive: u.IsActive,
      profileId: u.ProfileId,
      profileName: u.Profile?.Name || 'Unknown Profile',
      userRoleId: u.UserRoleId,
      userRoleName: u.UserRole?.Name,
      userType: u.UserType,
      userPermissionsMarketingUser: u.UserPermissionsMarketingUser,
      userPermissionsSupportUser: u.UserPermissionsSupportUser,
    };
  }
}

export const sfApi = SalesforceApiClient.getInstance();
