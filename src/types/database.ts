export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '17.2';
  };
  public: {
    Tables: {
      alarm_dispatch_logs: {
        Row: {
          days_before: number;
          id: string;
          prescription_id: string;
          sent_at: string;
          target_date: string;
          user_id: string;
        };
        Insert: {
          days_before: number;
          id?: string;
          prescription_id: string;
          sent_at?: string;
          target_date: string;
          user_id: string;
        };
        Update: {
          days_before?: number;
          id?: string;
          prescription_id?: string;
          sent_at?: string;
          target_date?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'alarm_dispatch_logs_prescription_id_fkey';
            columns: ['prescription_id'];
            isOneToOne: false;
            referencedRelation: 'prescriptions';
            referencedColumns: ['id'];
          },
        ];
      };
      alarm_settings: {
        Row: {
          created_at: string;
          days_before: number[];
          enabled: boolean;
          id: string;
          notify_hour: number;
          notify_minute: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          days_before?: number[];
          enabled?: boolean;
          id?: string;
          notify_hour?: number;
          notify_minute?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          days_before?: number[];
          enabled?: boolean;
          id?: string;
          notify_hour?: number;
          notify_minute?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          device_label: string;
          endpoint: string;
          id: string;
          p256dh: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          auth: string;
          created_at?: string;
          device_label?: string;
          endpoint: string;
          id?: string;
          p256dh: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          device_label?: string;
          endpoint?: string;
          id?: string;
          p256dh?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      intake_logs: {
        Row: {
          checked_at: string;
          id: string;
          intake_date: string;
          medication_id: string;
          prescription_id: string;
          timing: string;
          user_id: string;
        };
        Insert: {
          checked_at?: string;
          id?: string;
          intake_date: string;
          medication_id: string;
          prescription_id: string;
          timing: string;
          user_id: string;
        };
        Update: {
          checked_at?: string;
          id?: string;
          intake_date?: string;
          medication_id?: string;
          prescription_id?: string;
          timing?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'intake_logs_medication_id_fkey';
            columns: ['medication_id'];
            isOneToOne: false;
            referencedRelation: 'medications';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'intake_logs_prescription_id_fkey';
            columns: ['prescription_id'];
            isOneToOne: false;
            referencedRelation: 'prescriptions';
            referencedColumns: ['id'];
          },
        ];
      };
      medications: {
        Row: {
          avoid_conditions: Json;
          category: string;
          created_at: string;
          description: string;
          dosage: string;
          id: string;
          is_hidden: boolean;
          meal_relation: string;
          name: string;
          pill_appearance: string | null;
          pill_color: string;
          pill_imprint: string | null;
          pill_shape: string;
          precautions: string;
          prescription_id: string;
          sort_order: number;
          timings: string[];
          user_id: string;
        };
        Insert: {
          avoid_conditions?: Json;
          category?: string;
          created_at?: string;
          description?: string;
          dosage?: string;
          id?: string;
          is_hidden?: boolean;
          meal_relation?: string;
          name: string;
          pill_appearance?: string | null;
          pill_color?: string;
          pill_imprint?: string | null;
          pill_shape?: string;
          precautions?: string;
          prescription_id: string;
          sort_order?: number;
          timings?: string[];
          user_id: string;
        };
        Update: {
          avoid_conditions?: Json;
          category?: string;
          created_at?: string;
          description?: string;
          dosage?: string;
          id?: string;
          is_hidden?: boolean;
          meal_relation?: string;
          name?: string;
          pill_appearance?: string | null;
          pill_color?: string;
          pill_imprint?: string | null;
          pill_shape?: string;
          precautions?: string;
          prescription_id?: string;
          sort_order?: number;
          timings?: string[];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'medications_prescription_id_fkey';
            columns: ['prescription_id'];
            isOneToOne: false;
            referencedRelation: 'prescriptions';
            referencedColumns: ['id'];
          },
        ];
      };
      prescriptions: {
        Row: {
          alert_lead_days: number;
          created_at: string;
          hospital_name: string;
          id: string;
          is_hidden: boolean;
          memo: string | null;
          next_visit_date: string | null;
          pharmacy_name: string;
          prescribed_date: string;
          profile_id: string;
          status: string;
          title: string;
          total_days: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          alert_lead_days?: number;
          created_at?: string;
          hospital_name?: string;
          id?: string;
          is_hidden?: boolean;
          memo?: string | null;
          next_visit_date?: string | null;
          pharmacy_name?: string;
          prescribed_date: string;
          profile_id: string;
          status?: string;
          title: string;
          total_days?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          alert_lead_days?: number;
          created_at?: string;
          hospital_name?: string;
          id?: string;
          is_hidden?: boolean;
          memo?: string | null;
          next_visit_date?: string | null;
          pharmacy_name?: string;
          prescribed_date?: string;
          profile_id?: string;
          status?: string;
          title?: string;
          total_days?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'prescriptions_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          birth_year: string | null;
          color: string;
          created_at: string;
          id: string;
          is_main: boolean;
          name: string;
          note: string | null;
          relation: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          birth_year?: string | null;
          color?: string;
          created_at?: string;
          id?: string;
          is_main?: boolean;
          name: string;
          note?: string | null;
          relation?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          birth_year?: string | null;
          color?: string;
          created_at?: string;
          id?: string;
          is_main?: boolean;
          name?: string;
          note?: string | null;
          relation?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
