// Hand-written to match db/002_tables.sql. If the schema changes, update
// this alongside the migration (or swap in `supabase gen types typescript`).
//
// Shape (Row/Insert/Update/Relationships, Views, Functions) must match
// @supabase/postgrest-js's GenericTable/GenericSchema exactly, or the
// client's query builder silently degrades to `never` result types.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

/** Paid/unpaid part of each counted day of an approved leave request. */
export type DayBreakdown = { [date: string]: { paid: number; unpaid: number } };

export interface Database {
  public: {
    Tables: {
      branches: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          latitude: number;
          longitude: number;
          radius_meters: number;
          working_days: number[];
          work_start_time: string;
          work_end_time: string;
          is_active: boolean;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["branches"]["Row"]> & {
          organization_id: string;
          name: string;
          latitude: number;
          longitude: number;
        };
        Update: Partial<Database["public"]["Tables"]["branches"]["Row"]>;
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          organization_id: string;
          employee_code: string;
          full_name: string;
          phone: string | null;
          branch_id: string | null;
          location_required: boolean;
          is_active: boolean;
          role: "employee" | "admin";
          manager_id: string | null;
          punch_type: "app" | "selfie";
          tour_completed_at: string | null;
          start_date: string;
          end_date: string | null;
          field_visits_enabled: boolean;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["profiles"]["Row"]> & {
          id: string;
          organization_id: string;
          employee_code: string;
          full_name: string;
        };
        Update: Partial<Database["public"]["Tables"]["profiles"]["Row"]>;
        Relationships: [
          {
            foreignKeyName: "profiles_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      attendance: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          branch_id: string | null;
          attendance_date: string;
          punch_in: string | null;
          punch_in_lat: number | null;
          punch_in_lng: number | null;
          punch_in_photo_url: string | null;
          punch_out: string | null;
          punch_out_lat: number | null;
          punch_out_lng: number | null;
          punch_out_photo_url: string | null;
          log_data: Json;
          is_corrected: boolean;
          scheduled_start: string | null;
          scheduled_end: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["attendance"]["Row"]> & {
          organization_id: string;
          user_id: string;
          attendance_date: string;
        };
        Update: Partial<Database["public"]["Tables"]["attendance"]["Row"]>;
        Relationships: [
          {
            foreignKeyName: "attendance_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      holidays: {
        Row: {
          id: string;
          organization_id: string;
          date: string;
          name: string;
          branch_id: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["holidays"]["Row"]> & {
          organization_id: string;
          date: string;
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["holidays"]["Row"]>;
        Relationships: [
          {
            foreignKeyName: "holidays_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      leave_types: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          is_paid: boolean;
          annual_quota: number | null;
          carry_forward_max: number;
          color: string;
          is_active: boolean;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["leave_types"]["Row"]> & {
          organization_id: string;
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["leave_types"]["Row"]>;
        Relationships: [];
      };
      leave_requests: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          leave_type_id: string;
          start_date: string;
          end_date: string;
          is_half_day: boolean;
          reason: string | null;
          status: "pending" | "approved" | "rejected";
          reviewed_by: string | null;
          reviewed_at: string | null;
          review_note: string | null;
          day_breakdown: DayBreakdown | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["leave_requests"]["Row"]> & {
          organization_id: string;
          user_id: string;
          leave_type_id: string;
          start_date: string;
          end_date: string;
        };
        Update: Partial<Database["public"]["Tables"]["leave_requests"]["Row"]>;
        Relationships: [
          {
            foreignKeyName: "leave_requests_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leave_requests_leave_type_id_fkey";
            columns: ["leave_type_id"];
            isOneToOne: false;
            referencedRelation: "leave_types";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          id: string;
          name: string;
          is_active: boolean;
          leave_year_start_month: number;
          punch_reminders_enabled: boolean;
          punch_in_reminder_minutes: number;
          punch_out_reminder_minutes: number;
          overtime_min_minutes: number;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["organizations"]["Row"]> & {
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["organizations"]["Row"]>;
        Relationships: [];
      };
      leave_type_policies: {
        Row: {
          leave_type_id: string;
          organization_id: string;
          effective_from: string;
          annual_quota: number | null;
          carry_forward_max: number;
        };
        Insert: Database["public"]["Tables"]["leave_type_policies"]["Row"];
        Update: Partial<Database["public"]["Tables"]["leave_type_policies"]["Row"]>;
        Relationships: [];
      };
      leave_adjustments: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          leave_type_id: string;
          effective_date: string;
          days: number;
          note: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["leave_adjustments"]["Row"]> & {
          organization_id: string;
          user_id: string;
          leave_type_id: string;
          effective_date: string;
          days: number;
          note: string;
        };
        Update: Partial<Database["public"]["Tables"]["leave_adjustments"]["Row"]>;
        Relationships: [];
      };
      attendance_corrections: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          attendance_date: string;
          requested_in: string;
          requested_out: string | null;
          reason: string;
          status: "pending" | "approved" | "rejected";
          previous_in: string | null;
          previous_out: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          review_note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["attendance_corrections"]["Row"]> & {
          organization_id: string;
          user_id: string;
          attendance_date: string;
          requested_in: string;
          reason: string;
        };
        Update: Partial<Database["public"]["Tables"]["attendance_corrections"]["Row"]>;
        Relationships: [];
      };
      shifts: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          start_time: string;
          end_time: string;
          working_days: number[];
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["shifts"]["Row"]> & {
          organization_id: string;
          name: string;
          start_time: string;
          end_time: string;
          working_days: number[];
        };
        Update: Partial<Database["public"]["Tables"]["shifts"]["Row"]>;
        Relationships: [];
      };
      shift_assignments: {
        Row: {
          user_id: string;
          organization_id: string;
          effective_from: string;
          shift_id: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["shift_assignments"]["Row"]> & {
          user_id: string;
          organization_id: string;
          effective_from: string;
        };
        Update: Partial<Database["public"]["Tables"]["shift_assignments"]["Row"]>;
        Relationships: [];
      };
      roster_entries: {
        Row: {
          user_id: string;
          organization_id: string;
          date: string;
          shift_id: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["roster_entries"]["Row"]> & {
          user_id: string;
          organization_id: string;
          date: string;
        };
        Update: Partial<Database["public"]["Tables"]["roster_entries"]["Row"]>;
        Relationships: [];
      };
      punch_reminders: {
        Row: {
          user_id: string;
          attendance_date: string;
          kind: "in" | "out";
          organization_id: string;
          sent_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["punch_reminders"]["Row"]> & {
          user_id: string;
          attendance_date: string;
          kind: "in" | "out";
          organization_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["punch_reminders"]["Row"]>;
        Relationships: [];
      };
      field_visits: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          visit_date: string;
          client_name: string;
          note: string | null;
          photo_path: string;
          check_in_at: string;
          check_in_lat: number;
          check_in_lng: number;
          check_out_at: string | null;
          check_out_lat: number | null;
          check_out_lng: number | null;
          status: "open" | "done" | "missed";
        };
        Insert: Partial<Database["public"]["Tables"]["field_visits"]["Row"]> & {
          organization_id: string;
          user_id: string;
          visit_date: string;
          client_name: string;
          photo_path: string;
          check_in_lat: number;
          check_in_lng: number;
        };
        Update: Partial<Database["public"]["Tables"]["field_visits"]["Row"]>;
        Relationships: [];
      };
      platform_admins: {
        Row: {
          id: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["platform_admins"]["Row"]> & {
          id: string;
        };
        Update: Partial<Database["public"]["Tables"]["platform_admins"]["Row"]>;
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          type: string;
          title: string;
          body: string | null;
          link: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["notifications"]["Row"]> & {
          organization_id: string;
          user_id: string;
          type: string;
          title: string;
        };
        Update: Partial<Database["public"]["Tables"]["notifications"]["Row"]>;
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["push_subscriptions"]["Row"]> & {
          organization_id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
        };
        Update: Partial<Database["public"]["Tables"]["push_subscriptions"]["Row"]>;
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_platform_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      current_org_id: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      approve_attendance_correction: {
        Args: {
          p_correction_id: string;
          p_organization_id: string;
          p_reviewer: string;
          p_note: string | null;
        };
        Returns: Database["public"]["Tables"]["attendance_corrections"]["Row"][];
      };
    };
  };
}

export type Branch = Database["public"]["Tables"]["branches"]["Row"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type Attendance = Database["public"]["Tables"]["attendance"]["Row"];
export type Holiday = Database["public"]["Tables"]["holidays"]["Row"];
export type LeaveType = Database["public"]["Tables"]["leave_types"]["Row"];
export type LeaveRequest = Database["public"]["Tables"]["leave_requests"]["Row"];
export type LeaveTypePolicy = Database["public"]["Tables"]["leave_type_policies"]["Row"];
export type LeaveAdjustment = Database["public"]["Tables"]["leave_adjustments"]["Row"];
export type AttendanceCorrection = Database["public"]["Tables"]["attendance_corrections"]["Row"];
export type Shift = Database["public"]["Tables"]["shifts"]["Row"];
export type FieldVisit = Database["public"]["Tables"]["field_visits"]["Row"];
export type Organization = Database["public"]["Tables"]["organizations"]["Row"];
export type AppNotification = Database["public"]["Tables"]["notifications"]["Row"];
