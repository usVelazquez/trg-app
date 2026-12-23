// Definir contratos de datos

export interface User {
    id: number;
    name: string;
    email: string;
}

export interface AuthResponse {
    user: User;
    token: string;
}

export interface Account {
    id: number;
    name: string;
    is_active: boolean | number;
    balance?: number | string;
}

export interface Category {
    id: number;
    name: string;
    is_expense: boolean;
}

export interface Transaction {
    id: number;
    account_id: number;
    category_id: number;
    is_expense: boolean | number;
    is_transfer?: boolean | number;
    transfer_group_id?: string | null;
    amount: string;
    concept: string;
    occurred_at: string;
    account?: Pick<Account, 'id' | 'name'>;
    category?: Pick<Category, 'id' | 'name' | 'is_expense'>;
}

export interface CategorySummary {
    category_id: number;
    category_name: string;
    is_expense: boolean;
    transactions_count: number;
    total: number;
}

export interface SummaryResponse {
    period: {
        year: number;
        month: string;
        from: string;
        to: string;
    };
    totals: {
        income: number;
        expense: number;
        balance: number;
    };
    by_category: CategorySummary[];
}

export interface PaginatedResponse <T> {
    data: T[];
    current_page: number;
    last_page: number;
    total: number;
}

export interface SavingGoal {
    id: number;
    name: string;
    target_amount: string;
    saved_amount: string;
    deadline: string | null;
}