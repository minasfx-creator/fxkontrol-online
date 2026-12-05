export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      accreditation_packages: {
        Row: {
          agency: Database["public"]["Enums"]["accreditation_agency"]
          ai_validation_result: Json | null
          created_at: string
          documents: NonNullable<Json>
          event_id: string | null
          id: string
          notes: string | null
          status: Database["public"]["Enums"]["accreditation_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agency: Database["public"]["Enums"]["accreditation_agency"]
          ai_validation_result?: Json | null
          created_at?: string
          documents?: NonNullable<Json>
          event_id?: string | null
          id?: string
          notes?: string | null
          status?: Database["public"]["Enums"]["accreditation_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          agency?: Database["public"]["Enums"]["accreditation_agency"]
          ai_validation_result?: Json | null
          created_at?: string
          documents?: NonNullable<Json>
          event_id?: string | null
          id?: string
          notes?: string | null
          status?: Database["public"]["Enums"]["accreditation_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accreditation_packages_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_choreography_reasoning: {
        Row: {
          created_at: string
          open: boolean
          project_id: string
          result: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          open?: boolean
          project_id: string
          result: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          open?: boolean
          project_id?: string
          result?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_credit_balances: {
        Row: {
          created_at: string
          environment: string
          id: string
          monthly_included: number
          monthly_used: number
          pack_balance: number
          period_end: string | null
          plan_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          environment?: string
          id?: string
          monthly_included?: number
          monthly_used?: number
          pack_balance?: number
          period_end?: string | null
          plan_key?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          environment?: string
          id?: string
          monthly_included?: number
          monthly_used?: number
          pack_balance?: number
          period_end?: string | null
          plan_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_credit_ledger: {
        Row: {
          balance_after: number | null
          created_at: string
          delta: number
          environment: string
          id: string
          kind: string
          metadata: Json | null
          source_ref: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance_after?: number | null
          created_at?: string
          delta: number
          environment?: string
          id?: string
          kind: string
          metadata?: Json | null
          source_ref?: string | null
          user_id: string
        }
        Update: {
          balance_after?: number | null
          created_at?: string
          delta?: number
          environment?: string
          id?: string
          kind?: string
          metadata?: Json | null
          source_ref?: string | null
          user_id?: string
        }
        Relationships: []
      }
      artnet_modules: {
        Row: {
          channel_count: number
          clone_of: string | null
          created_at: string
          dmx_channel_count: number
          dmx_net: number
          dmx_start_address: number
          dmx_subnet: number
          dmx_universe: number
          gps_lat: number | null
          gps_lng: number | null
          id: string
          ip: string
          label: string | null
          module_address: number
          name: string
          port: number
          project_id: string
          redundancy_mode: string
          relay_server_url: string | null
          relay_token: string | null
          sort_order: number
          transport: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel_count?: number
          clone_of?: string | null
          created_at?: string
          dmx_channel_count?: number
          dmx_net?: number
          dmx_start_address?: number
          dmx_subnet?: number
          dmx_universe?: number
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          ip?: string
          label?: string | null
          module_address?: number
          name?: string
          port?: number
          project_id: string
          redundancy_mode?: string
          relay_server_url?: string | null
          relay_token?: string | null
          sort_order?: number
          transport?: string
          updated_at?: string
        }
        Update: {
          channel_count?: number
          clone_of?: string | null
          created_at?: string
          dmx_channel_count?: number
          dmx_net?: number
          dmx_start_address?: number
          dmx_subnet?: number
          dmx_universe?: number
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          ip?: string
          label?: string | null
          module_address?: number
          name?: string
          port?: number
          project_id?: string
          redundancy_mode?: string
          relay_server_url?: string | null
          relay_token?: string | null
          sort_order?: number
          transport?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "artnet_modules_clone_of_fkey"
            columns: ["clone_of"]
            isOneToOne: false
            referencedRelation: "artnet_modules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "artnet_modules_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      beta_feedback: {
        Row: {
          app_version: string | null
          attachments: NonNullable<Json>
          category: string
          contact_email: string | null
          created_at: string
          id: string
          message: string
          metadata: Json | null
          route: string | null
          severity: string | null
          user_agent: string | null
          user_id: string | null
          viewport: string | null
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          attachments?: NonNullable<Json>
          category: string
          contact_email?: string | null
          created_at?: string
          id?: string
          message: string
          metadata?: Json | null
          route?: string | null
          severity?: string | null
          user_agent?: string | null
          user_id?: string | null
          viewport?: string | null
        }
        Update: {
          app_version?: string | null
          attachments?: NonNullable<Json>
          category?: string
          contact_email?: string | null
          created_at?: string
          id?: string
          message?: string
          metadata?: Json | null
          route?: string | null
          severity?: string | null
          user_agent?: string | null
          user_id?: string | null
          viewport?: string | null
        }
        Relationships: []
      }
      bridge_pair_attempts: {
        Row: {
          attempted_at: string
          id: string
          ip: unknown
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          id?: string
          ip: unknown
        }
        Update: {
          attempted_at?: string
          id?: string
          ip?: unknown
        }
        Relationships: []
      }
      bridge_pairings: {
        Row: {
          bridge_token_id: string | null
          code: string
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          label: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bridge_token_id?: string | null
          code: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          label?: string
          user_id: string
        }
        Update: {
          bridge_token_id?: string | null
          code?: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          label?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bridge_pairings_bridge_token_id_fkey"
            columns: ["bridge_token_id"]
            isOneToOne: false
            referencedRelation: "bridge_tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      bridge_tokens: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          label: string
          last_used_at: string | null
          last_used_ip: unknown
          revoked_at: string | null
          token_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          id?: string
          label: string
          last_used_at?: string | null
          last_used_ip?: unknown
          revoked_at?: string | null
          token_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          label?: string
          last_used_at?: string | null
          last_used_ip?: unknown
          revoked_at?: string | null
          token_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      budgets: {
        Row: {
          created_at: string
          currency: string
          event_id: string | null
          id: string
          line_items: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          event_id?: string | null
          id?: string
          line_items?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          currency?: string
          event_id?: string | null
          id?: string
          line_items?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budgets_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      client_approvals: {
        Row: {
          approved: boolean
          approved_at: string | null
          approver_email: string | null
          comments: NonNullable<Json>
          created_at: string
          demo_session_id: string | null
          id: string
          owner_id: string
          preview_version: string
          scope: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          approved_at?: string | null
          approver_email?: string | null
          comments?: NonNullable<Json>
          created_at?: string
          demo_session_id?: string | null
          id?: string
          owner_id: string
          preview_version: string
          scope: string
          updated_at?: string
        }
        Update: {
          approved?: boolean
          approved_at?: string | null
          approver_email?: string | null
          comments?: NonNullable<Json>
          created_at?: string
          demo_session_id?: string | null
          id?: string
          owner_id?: string
          preview_version?: string
          scope?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_approvals_demo_session_id_fkey"
            columns: ["demo_session_id"]
            isOneToOne: false
            referencedRelation: "demo_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      command_journal: {
        Row: {
          acked_at: string | null
          attempts: number
          bridge_id: string | null
          command: Database["public"]["Enums"]["command_journal_command"]
          cue_id: string
          cue_type: string
          dedupe_key: string | null
          enqueued_at: string
          error: string | null
          event_kind: string
          id: string
          last_error: string | null
          latency_ms: number | null
          occurred_at: string
          operator_id: string | null
          payload: NonNullable<Json>
          project_id: string
          result: Database["public"]["Enums"]["command_journal_result"] | null
          sent_at: string | null
          show_run_id: string
          sim_time: number
          source: Database["public"]["Enums"]["command_journal_source"]
          state_after: string | null
          state_before: string | null
          status: string
          tick: number
          tick_seq: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acked_at?: string | null
          attempts?: number
          bridge_id?: string | null
          command?: Database["public"]["Enums"]["command_journal_command"]
          cue_id: string
          cue_type: string
          dedupe_key?: string | null
          enqueued_at?: string
          error?: string | null
          event_kind: string
          id?: string
          last_error?: string | null
          latency_ms?: number | null
          occurred_at?: string
          operator_id?: string | null
          payload?: NonNullable<Json>
          project_id: string
          result?: Database["public"]["Enums"]["command_journal_result"] | null
          sent_at?: string | null
          show_run_id: string
          sim_time?: number
          source?: Database["public"]["Enums"]["command_journal_source"]
          state_after?: string | null
          state_before?: string | null
          status?: string
          tick: number
          tick_seq?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          acked_at?: string | null
          attempts?: number
          bridge_id?: string | null
          command?: Database["public"]["Enums"]["command_journal_command"]
          cue_id?: string
          cue_type?: string
          dedupe_key?: string | null
          enqueued_at?: string
          error?: string | null
          event_kind?: string
          id?: string
          last_error?: string | null
          latency_ms?: number | null
          occurred_at?: string
          operator_id?: string | null
          payload?: NonNullable<Json>
          project_id?: string
          result?: Database["public"]["Enums"]["command_journal_result"] | null
          sent_at?: string | null
          show_run_id?: string
          sim_time?: number
          source?: Database["public"]["Enums"]["command_journal_source"]
          state_after?: string | null
          state_before?: string | null
          status?: string
          tick?: number
          tick_seq?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      demo_requests: {
        Row: {
          company: string
          created_at: string
          current_stack: string | null
          email: string
          evidence_paths: string[] | null
          id: string
          message: string | null
          name: string
          package_interest: string
          phone: string | null
          role: string | null
          show_scale: string | null
          source: string | null
          status: string
          updated_at: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          company: string
          created_at?: string
          current_stack?: string | null
          email: string
          evidence_paths?: string[] | null
          id?: string
          message?: string | null
          name: string
          package_interest: string
          phone?: string | null
          role?: string | null
          show_scale?: string | null
          source?: string | null
          status?: string
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          company?: string
          created_at?: string
          current_stack?: string | null
          email?: string
          evidence_paths?: string[] | null
          id?: string
          message?: string | null
          name?: string
          package_interest?: string
          phone?: string | null
          role?: string | null
          show_scale?: string | null
          source?: string | null
          status?: string
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      demo_sessions: {
        Row: {
          asset_ids: string[]
          created_at: string
          id: string
          next_step: string | null
          notes: string | null
          objections: string | null
          outcome: string
          owner_id: string
          prospect_audience: string
          prospect_company: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_ids?: string[]
          created_at?: string
          id?: string
          next_step?: string | null
          notes?: string | null
          objections?: string | null
          outcome?: string
          owner_id: string
          prospect_audience: string
          prospect_company: string
          updated_at?: string
        }
        Update: {
          asset_ids?: string[]
          created_at?: string
          id?: string
          next_step?: string | null
          notes?: string | null
          objections?: string | null
          outcome?: string
          owner_id?: string
          prospect_audience?: string
          prospect_company?: string
          updated_at?: string
        }
        Relationships: []
      }
      dmx_logs: {
        Row: {
          channel_data: NonNullable<Json>
          created_at: string
          id: string
          project_id: string
          protocol: string
          session_id: string
          source: string
          timestamp: string
          universe: number
        }
        ComputedFields: never
        Insert: {
          channel_data?: NonNullable<Json>
          created_at?: string
          id?: string
          project_id: string
          protocol?: string
          session_id: string
          source?: string
          timestamp?: string
          universe?: number
        }
        Update: {
          channel_data?: NonNullable<Json>
          created_at?: string
          id?: string
          project_id?: string
          protocol?: string
          session_id?: string
          source?: string
          timestamp?: string
          universe?: number
        }
        Relationships: [
          {
            foreignKeyName: "dmx_logs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      early_access_signups: {
        Row: {
          company: string | null
          created_at: string
          email: string
          id: string
          name: string | null
          referrer: string | null
          source: string
          use_case: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          created_at?: string
          email: string
          id?: string
          name?: string | null
          referrer?: string | null
          source?: string
          use_case?: string | null
          user_agent?: string | null
        }
        Update: {
          company?: string | null
          created_at?: string
          email?: string
          id?: string
          name?: string | null
          referrer?: string | null
          source?: string
          use_case?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      editor_layouts: {
        Row: {
          created_at: string
          id: string
          project_key: string
          state: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          project_key: string
          state?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          project_key?: string
          state?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      effect_package_versions: {
        Row: {
          artifact_url: string
          changelog: string | null
          engine_max: string | null
          engine_min: string
          id: string
          manifest: NonNullable<Json>
          package_id: string
          published_at: string
          sha256: string
          signature_algorithm: string
          signature_b64: string
          signature_key_id: string
          size_bytes: number
          version: string
        }
        ComputedFields: never
        Insert: {
          artifact_url: string
          changelog?: string | null
          engine_max?: string | null
          engine_min: string
          id?: string
          manifest: NonNullable<Json>
          package_id: string
          published_at?: string
          sha256: string
          signature_algorithm: string
          signature_b64: string
          signature_key_id: string
          size_bytes: number
          version: string
        }
        Update: {
          artifact_url?: string
          changelog?: string | null
          engine_max?: string | null
          engine_min?: string
          id?: string
          manifest?: NonNullable<Json>
          package_id?: string
          published_at?: string
          sha256?: string
          signature_algorithm?: string
          signature_b64?: string
          signature_key_id?: string
          size_bytes?: number
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "effect_package_versions_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "effect_packages"
            referencedColumns: ["package_id"]
          },
        ]
      }
      effect_packages: {
        Row: {
          author: string
          category: string
          created_at: string
          description: string
          id: string
          latest_version: string | null
          name: string
          package_id: string
          preview_url: string | null
          tags: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author: string
          category?: string
          created_at?: string
          description?: string
          id?: string
          latest_version?: string | null
          name: string
          package_id: string
          preview_url?: string | null
          tags?: string[]
          updated_at?: string
        }
        Update: {
          author?: string
          category?: string
          created_at?: string
          description?: string
          id?: string
          latest_version?: string | null
          name?: string
          package_id?: string
          preview_url?: string | null
          tags?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      entitlements: {
        Row: {
          display_name: string
          features: NonNullable<Json>
          limits: NonNullable<Json>
          plan_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          display_name: string
          features?: NonNullable<Json>
          limits?: NonNullable<Json>
          plan_key: string
          updated_at?: string
        }
        Update: {
          display_name?: string
          features?: NonNullable<Json>
          limits?: NonNullable<Json>
          plan_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      events: {
        Row: {
          client_name: string | null
          created_at: string
          event_date: string | null
          event_time: string | null
          event_type: string | null
          id: string
          location: string | null
          name: string
          notes: string | null
          project_id: string | null
          status: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_name?: string | null
          created_at?: string
          event_date?: string | null
          event_time?: string | null
          event_type?: string | null
          id?: string
          location?: string | null
          name: string
          notes?: string | null
          project_id?: string | null
          status?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          client_name?: string | null
          created_at?: string
          event_date?: string | null
          event_time?: string | null
          event_type?: string | null
          id?: string
          location?: string | null
          name?: string
          notes?: string | null
          project_id?: string | null
          status?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      executive_reports: {
        Row: {
          created_at: string
          id: string
          readiness_status: string
          report_data: NonNullable<Json>
          show_name: string
          user_id: string
          verification_level: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          readiness_status?: string
          report_data: NonNullable<Json>
          show_name?: string
          user_id: string
          verification_level?: string
        }
        Update: {
          created_at?: string
          id?: string
          readiness_status?: string
          report_data?: NonNullable<Json>
          show_name?: string
          user_id?: string
          verification_level?: string
        }
        Relationships: []
      }
      export_jobs: {
        Row: {
          bytes: number | null
          completed_at: string | null
          created_at: string
          error: string | null
          id: string
          kind: string
          payload_url: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bytes?: number | null
          completed_at?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind: string
          payload_url?: string | null
          status?: string
          user_id?: string
        }
        Update: {
          bytes?: number | null
          completed_at?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          payload_url?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      fxk_relay_devices: {
        Row: {
          created_at: string
          device_id: string
          id: string
          ip_address: string | null
          label: string
          local_key: string
          protocol_version: string
          safety_class: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id: string
          id?: string
          ip_address?: string | null
          label?: string
          local_key: string
          protocol_version?: string
          safety_class?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_id?: string
          id?: string
          ip_address?: string | null
          label?: string
          local_key?: string
          protocol_version?: string
          safety_class?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      go_live_checklists: {
        Row: {
          created_at: string
          evaluated_at: string | null
          id: string
          no_go_reasons: NonNullable<Json>
          open_critical_bugs: NonNullable<Json>
          owner_id: string
          platform_target: string
          rollback_steps: NonNullable<Json>
          rollback_validated: boolean
          rollback_validated_at: string | null
          rollback_validated_by: string | null
          scheduled_at: string | null
          show_name: string
          status: string
          updated_at: string
          venue: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          evaluated_at?: string | null
          id?: string
          no_go_reasons?: NonNullable<Json>
          open_critical_bugs?: NonNullable<Json>
          owner_id: string
          platform_target?: string
          rollback_steps?: NonNullable<Json>
          rollback_validated?: boolean
          rollback_validated_at?: string | null
          rollback_validated_by?: string | null
          scheduled_at?: string | null
          show_name?: string
          status?: string
          updated_at?: string
          venue?: string | null
        }
        Update: {
          created_at?: string
          evaluated_at?: string | null
          id?: string
          no_go_reasons?: NonNullable<Json>
          open_critical_bugs?: NonNullable<Json>
          owner_id?: string
          platform_target?: string
          rollback_steps?: NonNullable<Json>
          rollback_validated?: boolean
          rollback_validated_at?: string | null
          rollback_validated_by?: string | null
          scheduled_at?: string | null
          show_name?: string
          status?: string
          updated_at?: string
          venue?: string | null
        }
        Relationships: []
      }
      go_live_evidence: {
        Row: {
          captured_at: string
          captured_by: string
          checklist_id: string
          created_at: string
          filename: string
          id: string
          item_id: string
          kind: string
          mime_type: string | null
          sha256: string | null
          size_bytes: number | null
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          captured_at?: string
          captured_by: string
          checklist_id: string
          created_at?: string
          filename: string
          id?: string
          item_id: string
          kind: string
          mime_type?: string | null
          sha256?: string | null
          size_bytes?: number | null
          storage_path: string
        }
        Update: {
          captured_at?: string
          captured_by?: string
          checklist_id?: string
          created_at?: string
          filename?: string
          id?: string
          item_id?: string
          kind?: string
          mime_type?: string | null
          sha256?: string | null
          size_bytes?: number | null
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "go_live_evidence_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "go_live_checklists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "go_live_evidence_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "go_live_items"
            referencedColumns: ["id"]
          },
        ]
      }
      go_live_items: {
        Row: {
          checklist_id: string
          created_at: string
          description: string | null
          evidence_required: boolean
          id: string
          is_blocker: boolean
          is_critical: boolean
          label: string
          notes: string | null
          section: string
          sort_order: number
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          checklist_id: string
          created_at?: string
          description?: string | null
          evidence_required?: boolean
          id?: string
          is_blocker?: boolean
          is_critical?: boolean
          label: string
          notes?: string | null
          section: string
          sort_order?: number
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          checklist_id?: string
          created_at?: string
          description?: string | null
          evidence_required?: boolean
          id?: string
          is_blocker?: boolean
          is_critical?: boolean
          label?: string
          notes?: string | null
          section?: string
          sort_order?: number
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "go_live_items_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "go_live_checklists"
            referencedColumns: ["id"]
          },
        ]
      }
      go_live_signoffs: {
        Row: {
          checklist_id: string
          id: string
          role: string
          signature_text: string | null
          signed_at: string
          signed_by: string
          signer_email: string | null
          signer_name: string
        }
        ComputedFields: never
        Insert: {
          checklist_id: string
          id?: string
          role: string
          signature_text?: string | null
          signed_at?: string
          signed_by: string
          signer_email?: string | null
          signer_name: string
        }
        Update: {
          checklist_id?: string
          id?: string
          role?: string
          signature_text?: string | null
          signed_at?: string
          signed_by?: string
          signer_email?: string | null
          signer_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "go_live_signoffs_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "go_live_checklists"
            referencedColumns: ["id"]
          },
        ]
      }
      grok_choreography_metrics: {
        Row: {
          bytes: number | null
          counters: NonNullable<Json>
          created_at: string
          duration_ms: number | null
          event_type: string
          id: string
          isolate_started_at: string | null
          model: string | null
          outcome: string | null
          reason: string | null
          request_id: string | null
          stage: string | null
          status: number | null
        }
        ComputedFields: never
        Insert: {
          bytes?: number | null
          counters?: NonNullable<Json>
          created_at?: string
          duration_ms?: number | null
          event_type: string
          id?: string
          isolate_started_at?: string | null
          model?: string | null
          outcome?: string | null
          reason?: string | null
          request_id?: string | null
          stage?: string | null
          status?: number | null
        }
        Update: {
          bytes?: number | null
          counters?: NonNullable<Json>
          created_at?: string
          duration_ms?: number | null
          event_type?: string
          id?: string
          isolate_started_at?: string | null
          model?: string | null
          outcome?: string | null
          reason?: string | null
          request_id?: string | null
          stage?: string | null
          status?: number | null
        }
        Relationships: []
      }
      health_incidents: {
        Row: {
          created_at: string
          id: string
          incident_at: string
          incident_id: string
          message: string
          project_id: string
          resolved: boolean
          resolved_at: string | null
          severity: string
          subsystem: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          incident_at: string
          incident_id: string
          message: string
          project_id: string
          resolved?: boolean
          resolved_at?: string | null
          severity: string
          subsystem: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          incident_at?: string
          incident_id?: string
          message?: string
          project_id?: string
          resolved?: boolean
          resolved_at?: string | null
          severity?: string
          subsystem?: string
          user_id?: string
        }
        Relationships: []
      }
      health_snapshots: {
        Row: {
          active_incidents: number
          created_at: string
          global_level: string
          global_score: number
          id: string
          project_id: string
          subsystem_scores: NonNullable<Json>
          uptime_ms: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_incidents?: number
          created_at?: string
          global_level: string
          global_score: number
          id?: string
          project_id: string
          subsystem_scores?: NonNullable<Json>
          uptime_ms?: number
          user_id: string
        }
        Update: {
          active_incidents?: number
          created_at?: string
          global_level?: string
          global_score?: number
          id?: string
          project_id?: string
          subsystem_scores?: NonNullable<Json>
          uptime_ms?: number
          user_id?: string
        }
        Relationships: []
      }
      imported_fwe_effects: {
        Row: {
          created_at: string
          effect: NonNullable<Json>
          effect_id: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          effect: NonNullable<Json>
          effect_id: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          effect?: NonNullable<Json>
          effect_id?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      layout_presets: {
        Row: {
          category_overrides: NonNullable<Json>
          created_at: string
          id: string
          name: string
          preset_base: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_overrides?: NonNullable<Json>
          created_at?: string
          id?: string
          name: string
          preset_base?: string
          user_id: string
        }
        Update: {
          category_overrides?: NonNullable<Json>
          created_at?: string
          id?: string
          name?: string
          preset_base?: string
          user_id?: string
        }
        Relationships: []
      }
      marketplace_signing_keys: {
        Row: {
          active: boolean
          algorithm: string
          created_at: string
          key_id: string
          public_key_jwk: NonNullable<Json>
          publisher: string
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          algorithm: string
          created_at?: string
          key_id: string
          public_key_jwk: NonNullable<Json>
          publisher: string
          revoked_at?: string | null
        }
        Update: {
          active?: boolean
          algorithm?: string
          created_at?: string
          key_id?: string
          public_key_jwk?: NonNullable<Json>
          publisher?: string
          revoked_at?: string | null
        }
        Relationships: []
      }
      operator_authorizations: {
        Row: {
          created_at: string
          granted_at: string
          granted_by: string | null
          id: string
          notes: string | null
          real_fire_enabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_at?: string
          granted_by?: string | null
          id?: string
          notes?: string | null
          real_fire_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_at?: string
          granted_by?: string | null
          id?: string
          notes?: string | null
          real_fire_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      plg_events: {
        Row: {
          created_at: string
          event_type: string
          feature: string | null
          id: string
          metadata: NonNullable<Json>
          plan_key: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          feature?: string | null
          id?: string
          metadata?: NonNullable<Json>
          plan_key?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          event_type?: string
          feature?: string | null
          id?: string
          metadata?: NonNullable<Json>
          plan_key?: string | null
          user_id?: string
        }
        Relationships: []
      }
      positions: {
        Row: {
          color: string
          created_at: string
          heading: number
          id: string
          name: string
          pitch: number
          project_id: string
          roll: number
          sort_order: number
          type: string
          x: number
          y: number
          z: number
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          heading?: number
          id?: string
          name: string
          pitch?: number
          project_id: string
          roll?: number
          sort_order?: number
          type?: string
          x?: number
          y?: number
          z?: number
        }
        Update: {
          color?: string
          created_at?: string
          heading?: number
          id?: string
          name?: string
          pitch?: number
          project_id?: string
          roll?: number
          sort_order?: number
          type?: string
          x?: number
          y?: number
          z?: number
        }
        Relationships: [
          {
            foreignKeyName: "positions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          company: string | null
          created_at: string
          display_name: string | null
          id: string
          phone: string | null
          role_title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          company?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          phone?: string | null
          role_title?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          company?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          phone?: string | null
          role_title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      project_versions: {
        Row: {
          created_at: string
          created_by: string
          cue_count: number
          duration: number
          id: string
          label: string | null
          project_id: string
          snapshot: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          cue_count?: number
          duration?: number
          id?: string
          label?: string | null
          project_id: string
          snapshot: NonNullable<Json>
          version: number
        }
        Update: {
          created_at?: string
          created_by?: string
          cue_count?: number
          duration?: number
          id?: string
          label?: string | null
          project_id?: string
          snapshot?: NonNullable<Json>
          version?: number
        }
        Relationships: []
      }
      projects: {
        Row: {
          audio_url: string | null
          bpm: number | null
          created_at: string
          duration: number
          id: string
          name: string
          playback_speed: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          audio_url?: string | null
          bpm?: number | null
          created_at?: string
          duration?: number
          id?: string
          name?: string
          playback_speed?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          audio_url?: string | null
          bpm?: number | null
          created_at?: string
          duration?: number
          id?: string
          name?: string
          playback_speed?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pyro_equipment: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          equipment_id: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: NonNullable<Json>
          equipment_id: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          equipment_id?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rider_templates: {
        Row: {
          created_at: string
          id: string
          name: string
          sections: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name?: string
          sections?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sections?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      saved_locations: {
        Row: {
          alt: number
          created_at: string
          id: string
          lat: number
          lon: number
          name: string
          scene_radius: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alt?: number
          created_at?: string
          id?: string
          lat: number
          lon: number
          name: string
          scene_radius?: number
          user_id: string
        }
        Update: {
          alt?: number
          created_at?: string
          id?: string
          lat?: number
          lon?: number
          name?: string
          scene_radius?: number
          user_id?: string
        }
        Relationships: []
      }
      setlists: {
        Row: {
          created_at: string
          id: string
          project_id: string
          tracks: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          project_id: string
          tracks?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          project_id?: string
          tracks?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "setlists_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      show_settings: {
        Row: {
          channel_count: number | null
          client_name: string | null
          created_at: string
          fallout_radius: number | null
          firing_system: string | null
          fleet_size: number | null
          geofence_radius: number | null
          gps_alt: number | null
          gps_lat: number | null
          gps_lng: number | null
          humidity: number | null
          id: string
          led_fps: number | null
          license_number: string | null
          max_altitude: number | null
          max_velocity: number | null
          module_count: number | null
          nfpa_category: string | null
          notes: string | null
          project_id: string
          protocol: string | null
          safety_radius: number | null
          show_date: string | null
          start_method: string | null
          temperature: number | null
          timezone: string | null
          updated_at: string
          venue_name: string | null
          wind_direction: number | null
          wind_speed: number | null
        }
        ComputedFields: never
        Insert: {
          channel_count?: number | null
          client_name?: string | null
          created_at?: string
          fallout_radius?: number | null
          firing_system?: string | null
          fleet_size?: number | null
          geofence_radius?: number | null
          gps_alt?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          humidity?: number | null
          id?: string
          led_fps?: number | null
          license_number?: string | null
          max_altitude?: number | null
          max_velocity?: number | null
          module_count?: number | null
          nfpa_category?: string | null
          notes?: string | null
          project_id: string
          protocol?: string | null
          safety_radius?: number | null
          show_date?: string | null
          start_method?: string | null
          temperature?: number | null
          timezone?: string | null
          updated_at?: string
          venue_name?: string | null
          wind_direction?: number | null
          wind_speed?: number | null
        }
        Update: {
          channel_count?: number | null
          client_name?: string | null
          created_at?: string
          fallout_radius?: number | null
          firing_system?: string | null
          fleet_size?: number | null
          geofence_radius?: number | null
          gps_alt?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          humidity?: number | null
          id?: string
          led_fps?: number | null
          license_number?: string | null
          max_altitude?: number | null
          max_velocity?: number | null
          module_count?: number | null
          nfpa_category?: string | null
          notes?: string | null
          project_id?: string
          protocol?: string | null
          safety_radius?: number | null
          show_date?: string | null
          start_method?: string | null
          temperature?: number | null
          timezone?: string | null
          updated_at?: string
          venue_name?: string | null
          wind_direction?: number | null
          wind_speed?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "show_settings_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      show_styles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          source_show_name: string | null
          style_data: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          source_show_name?: string | null
          style_data?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          source_show_name?: string | null
          style_data?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      subscription_features: {
        Row: {
          expires_at: string | null
          plan_key: string
          source: string
          synced_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at?: string | null
          plan_key?: string
          source?: string
          synced_at?: string
          user_id: string
        }
        Update: {
          expires_at?: string | null
          plan_key?: string
          source?: string
          synced_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_features_plan_key_fkey"
            columns: ["plan_key"]
            isOneToOne: false
            referencedRelation: "entitlements"
            referencedColumns: ["plan_key"]
          },
        ]
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean | null
          created_at: string | null
          current_period_end: string | null
          current_period_start: string | null
          environment: string
          id: string
          paddle_customer_id: string
          paddle_subscription_id: string
          price_id: string
          product_id: string
          status: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          paddle_customer_id: string
          paddle_subscription_id: string
          price_id: string
          product_id: string
          status?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          paddle_customer_id?: string
          paddle_subscription_id?: string
          price_id?: string
          product_id?: string
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      terrain_height_cache: {
        Row: {
          created_at: string
          id: string
          project_id: string
          sample_count: number
          source_lod: number | null
          tileset_kind: string
          tileset_version: string
          updated_at: string
          user_id: string
          x_tenths: number
          y: number
          z_tenths: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          project_id: string
          sample_count?: number
          source_lod?: number | null
          tileset_kind?: string
          tileset_version?: string
          updated_at?: string
          user_id: string
          x_tenths: number
          y: number
          z_tenths: number
        }
        Update: {
          created_at?: string
          id?: string
          project_id?: string
          sample_count?: number
          source_lod?: number | null
          tileset_kind?: string
          tileset_version?: string
          updated_at?: string
          user_id?: string
          x_tenths?: number
          y?: number
          z_tenths?: number
        }
        Relationships: []
      }
      timeline_items: {
        Row: {
          created_at: string
          effect_id: string
          extra: Json | null
          id: string
          notes: string | null
          pos_x: number
          pos_y: number
          pos_z: number
          position_id: string | null
          position_name: string | null
          programming: Json | null
          project_id: string
          start_time: number
          track_index: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          effect_id: string
          extra?: Json | null
          id?: string
          notes?: string | null
          pos_x?: number
          pos_y?: number
          pos_z?: number
          position_id?: string | null
          position_name?: string | null
          programming?: Json | null
          project_id: string
          start_time?: number
          track_index?: number
        }
        Update: {
          created_at?: string
          effect_id?: string
          extra?: Json | null
          id?: string
          notes?: string | null
          pos_x?: number
          pos_y?: number
          pos_z?: number
          position_id?: string | null
          position_name?: string | null
          programming?: Json | null
          project_id?: string
          start_time?: number
          track_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "timeline_items_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timeline_items_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      trajectories: {
        Row: {
          created_at: string
          id: string
          name: string
          position_id: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name?: string
          position_id: string
          project_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          position_id?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trajectories_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trajectories_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      tuya_groups: {
        Row: {
          bank: string
          created_at: string
          device_count: number
          enabled: boolean
          id: string
          tuya_group_id: string
          tuya_group_name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bank: string
          created_at?: string
          device_count?: number
          enabled?: boolean
          id?: string
          tuya_group_id: string
          tuya_group_name?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          bank?: string
          created_at?: string
          device_count?: number
          enabled?: boolean
          id?: string
          tuya_group_id?: string
          tuya_group_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_library_assets: {
        Row: {
          category: string
          created_at: string
          description: string | null
          file_format: string
          file_path: string
          file_size: number | null
          id: string
          name: string
          source: string
          tags: string[] | null
          thumbnail_base64: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          file_format?: string
          file_path: string
          file_size?: number | null
          id?: string
          name: string
          source?: string
          tags?: string[] | null
          thumbnail_base64?: string | null
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          file_format?: string
          file_path?: string
          file_size?: number | null
          id?: string
          name?: string
          source?: string
          tags?: string[] | null
          thumbnail_base64?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      waypoints: {
        Row: {
          created_at: string
          id: string
          sort_order: number
          time_seconds: number
          trajectory_id: string
          x: number
          y: number
          z: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          sort_order?: number
          time_seconds?: number
          trajectory_id: string
          x?: number
          y?: number
          z?: number
        }
        Update: {
          created_at?: string
          id?: string
          sort_order?: number
          time_seconds?: number
          trajectory_id?: string
          x?: number
          y?: number
          z?: number
        }
        Relationships: [
          {
            foreignKeyName: "waypoints_trajectory_id_fkey"
            columns: ["trajectory_id"]
            isOneToOne: false
            referencedRelation: "trajectories"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      consume_ai_credit: {
        Args: { amount?: number; env: string; uid: string }
        Returns: Json
      }
      credit_ai_pack: {
        Args: {
          env: string
          p_amount: number
          p_source_ref: string
          uid: string
        }
        Returns: undefined
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      ensure_ai_credit_balance: {
        Args: { env: string; uid: string }
        Returns: undefined
      }
      grant_plan_credits: {
        Args: {
          env: string
          p_monthly_included: number
          p_period_end: string
          p_plan_key: string
          uid: string
        }
        Returns: undefined
      }
      has_active_subscription: {
        Args: { check_env?: string; user_uuid: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_project_owner: { Args: { p_project_id: string }; Returns: boolean }
      is_real_fire_authorized: { Args: { uid: string }; Returns: boolean }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      next_project_version: { Args: { p_project_id: string }; Returns: number }
      owns_demo_session: { Args: { p_session_id: string }; Returns: boolean }
      purge_terrain_height_cache: {
        Args: {
          p_current_version: string
          p_max_age_days: number
          p_project_id: string
          p_tileset_kind: string
        }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      save_project_atomic: {
        Args: {
          p_positions: Json
          p_project: Json
          p_project_id: string
          p_timeline_items: Json
          p_trajectories: Json
        }
        Returns: string
      }
      user_has_feature: {
        Args: { feat: string; uid: string }
        Returns: boolean
      }
      user_plan_key: { Args: { uid: string }; Returns: string }
      user_within_limit: {
        Args: { lim: string; uid: string; val: number }
        Returns: boolean
      }
    }
    Enums: {
      accreditation_agency:
        | "exercito"
        | "decea"
        | "bombeiros"
        | "prefeitura"
        | "anac"
      accreditation_status:
        | "draft"
        | "validating"
        | "approved"
        | "rejected"
        | "submitted"
      app_role: "admin" | "moderator" | "user"
      command_journal_command:
        | "arm"
        | "disarm"
        | "fire"
        | "estop"
        | "reset"
        | "pair"
        | "token_rotate"
        | "bridge_connect"
        | "bridge_disconnect"
        | "safety_block"
        | "precheck_fail"
        | "sync"
      command_journal_result: "ok" | "blocked" | "error"
      command_journal_source: "ui" | "bridge" | "adapter" | "system"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      accreditation_agency: [
        "exercito",
        "decea",
        "bombeiros",
        "prefeitura",
        "anac",
      ],
      accreditation_status: [
        "draft",
        "validating",
        "approved",
        "rejected",
        "submitted",
      ],
      app_role: ["admin", "moderator", "user"],
      command_journal_command: [
        "arm",
        "disarm",
        "fire",
        "estop",
        "reset",
        "pair",
        "token_rotate",
        "bridge_connect",
        "bridge_disconnect",
        "safety_block",
        "precheck_fail",
        "sync",
      ],
      command_journal_result: ["ok", "blocked", "error"],
      command_journal_source: ["ui", "bridge", "adapter", "system"],
    },
  },
} as const
