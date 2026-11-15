export const ROLES=['PASSENGER','OPERATOR','PORT_PERSONNEL','LGU_ADMIN','SUPER_ADMIN'] as const;
export type Role=typeof ROLES[number];
export const ACCOUNT_STATUSES=['ACTIVE','SUSPENDED','DISABLED'] as const;
export type AccountStatus=typeof ACCOUNT_STATUSES[number];
