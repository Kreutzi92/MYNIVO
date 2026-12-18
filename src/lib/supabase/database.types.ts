
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "accounts": {
                  Row: {
                    "archived": boolean,"color": string,"created_at": string,"credit_limit_cents": number | null,"currency": string,"household_id": string | null,"id": string,"is_liquid": boolean,"name": string,"opening_balance_cents": number,"opening_date": string,"owner_id": string,"type": Database["public"]['Enums']["account_type"],"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"color"?: string,"created_at"?: string,"credit_limit_cents"?: number | null,"currency"?: string,"household_id"?: string | null,"id"?: string,"is_liquid"?: boolean,"name": string,"opening_balance_cents"?: number,"opening_date"?: string,"owner_id": string,"type"?: Database["public"]['Enums']["account_type"],"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "archived"?: boolean,"color"?: string,"created_at"?: string,"credit_limit_cents"?: number | null,"currency"?: string,"household_id"?: string | null,"id"?: string,"is_liquid"?: boolean,"name"?: string,"opening_balance_cents"?: number,"opening_date"?: string,"owner_id"?: string,"type"?: Database["public"]['Enums']["account_type"],"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "accounts_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"entity": string,"entity_id": string | null,"household_id": string | null,"id": number,"meta": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"entity": string,"entity_id"?: string | null,"household_id"?: string | null,"id"?: never,"meta"?: NonNullable<Json>
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"entity"?: string,"entity_id"?: string | null,"household_id"?: string | null,"id"?: never,"meta"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"budgets": {
                  Row: {
                    "amount_cents": number,"category_id": string | null,"created_at": string,"end_date": string | null,"household_id": string | null,"id": string,"name": string,"owner_id": string,"period": Database["public"]['Enums']["budget_period"],"reserve_in_free_money": boolean,"start_date": string | null,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"category_id"?: string | null,"created_at"?: string,"end_date"?: string | null,"household_id"?: string | null,"id"?: string,"name": string,"owner_id": string,"period"?: Database["public"]['Enums']["budget_period"],"reserve_in_free_money"?: boolean,"start_date"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "amount_cents"?: number,"category_id"?: string | null,"created_at"?: string,"end_date"?: string | null,"household_id"?: string | null,"id"?: string,"name"?: string,"owner_id"?: string,"period"?: Database["public"]['Enums']["budget_period"],"reserve_in_free_money"?: boolean,"start_date"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "budgets_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "transaction_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "budgets_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"calendars": {
                  Row: {
                    "color": string,"created_at": string,"household_id": string | null,"id": string,"is_default": boolean,"name": string,"owner_id": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"household_id"?: string | null,"id"?: string,"is_default"?: boolean,"name": string,"owner_id": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"household_id"?: string | null,"id"?: string,"is_default"?: boolean,"name"?: string,"owner_id"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendars_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"child_ledger": {
                  Row: {
                    "amount_cents": number,"child_id": string,"created_at": string,"created_by": string | null,"id": string,"kind": string,"points": number,"reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents"?: number,"child_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": string,"points"?: number,"reason"?: string | null
                  }
                  Update: {
                    "amount_cents"?: number,"child_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"points"?: number,"reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "child_ledger_child_id_fkey"
      columns: ["child_id"]
isOneToOne: false
      referencedRelation: "children"
      referencedColumns: ["id"]
    }
                  ]
                },"child_timetable": {
                  Row: {
                    "child_id": string,"ends": string,"id": string,"room": string | null,"starts": string,"subject": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "child_id": string,"ends": string,"id"?: string,"room"?: string | null,"starts": string,"subject": string,"weekday": number
                  }
                  Update: {
                    "child_id"?: string,"ends"?: string,"id"?: string,"room"?: string | null,"starts"?: string,"subject"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "child_timetable_child_id_fkey"
      columns: ["child_id"]
isOneToOne: false
      referencedRelation: "children"
      referencedColumns: ["id"]
    }
                  ]
                },"child_wishlist": {
                  Row: {
                    "child_id": string,"created_at": string,"fulfilled": boolean,"id": string,"link": string | null,"occasion": string | null,"price_cents": number | null,"reserved_by": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "child_id": string,"created_at"?: string,"fulfilled"?: boolean,"id"?: string,"link"?: string | null,"occasion"?: string | null,"price_cents"?: number | null,"reserved_by"?: string | null,"title": string
                  }
                  Update: {
                    "child_id"?: string,"created_at"?: string,"fulfilled"?: boolean,"id"?: string,"link"?: string | null,"occasion"?: string | null,"price_cents"?: number | null,"reserved_by"?: string | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "child_wishlist_child_id_fkey"
      columns: ["child_id"]
isOneToOne: false
      referencedRelation: "children"
      referencedColumns: ["id"]
    }
                  ]
                },"children": {
                  Row: {
                    "allowance_cents": number | null,"allowance_interval": string | null,"birthday": string | null,"class_name": string | null,"color": string,"created_at": string,"created_by": string | null,"first_name": string,"household_id": string,"id": string,"institution_name": string | null,"institution_type": string | null,"linked_user_id": string | null,"notes": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allowance_cents"?: number | null,"allowance_interval"?: string | null,"birthday"?: string | null,"class_name"?: string | null,"color"?: string,"created_at"?: string,"created_by"?: string | null,"first_name": string,"household_id": string,"id"?: string,"institution_name"?: string | null,"institution_type"?: string | null,"linked_user_id"?: string | null,"notes"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "allowance_cents"?: number | null,"allowance_interval"?: string | null,"birthday"?: string | null,"class_name"?: string | null,"color"?: string,"created_at"?: string,"created_by"?: string | null,"first_name"?: string,"household_id"?: string,"id"?: string,"institution_name"?: string | null,"institution_type"?: string | null,"linked_user_id"?: string | null,"notes"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "children_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"dashboard_layouts": {
                  Row: {
                    "created_at": string,"household_id": string | null,"id": string,"scope": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"household_id"?: string | null,"id"?: string,"scope": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"household_id"?: string | null,"id"?: string,"scope"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dashboard_layouts_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"dashboard_widgets": {
                  Row: {
                    "config": NonNullable<Json>,"hidden": boolean,"id": string,"layout_id": string,"position": number,"size": string,"widget_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "config"?: NonNullable<Json>,"hidden"?: boolean,"id"?: string,"layout_id": string,"position"?: number,"size"?: string,"widget_type": string
                  }
                  Update: {
                    "config"?: NonNullable<Json>,"hidden"?: boolean,"id"?: string,"layout_id"?: string,"position"?: number,"size"?: string,"widget_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dashboard_widgets_layout_id_fkey"
      columns: ["layout_id"]
isOneToOne: false
      referencedRelation: "dashboard_layouts"
      referencedColumns: ["id"]
    }
                  ]
                },"debt_payments": {
                  Row: {
                    "created_at": string,"debt_id": string,"id": string,"interest_cents": number,"is_special": boolean,"owner_id": string,"paid_on": string,"principal_cents": number,"transaction_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"debt_id": string,"id"?: string,"interest_cents"?: number,"is_special"?: boolean,"owner_id": string,"paid_on"?: string,"principal_cents": number,"transaction_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"debt_id"?: string,"id"?: string,"interest_cents"?: number,"is_special"?: boolean,"owner_id"?: string,"paid_on"?: string,"principal_cents"?: number,"transaction_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "debt_payments_debt_id_fkey"
      columns: ["debt_id"]
isOneToOne: false
      referencedRelation: "debts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "debt_payments_transaction_id_fkey"
      columns: ["transaction_id"]
isOneToOne: false
      referencedRelation: "transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"debts": {
                  Row: {
                    "account_id": string | null,"closed_at": string | null,"created_at": string,"creditor": string,"household_id": string | null,"id": string,"interest_rate": number,"monthly_rate_cents": number,"next_due_date": string | null,"note": string | null,"original_cents": number,"owner_id": string,"start_date": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"closed_at"?: string | null,"created_at"?: string,"creditor": string,"household_id"?: string | null,"id"?: string,"interest_rate"?: number,"monthly_rate_cents"?: number,"next_due_date"?: string | null,"note"?: string | null,"original_cents": number,"owner_id": string,"start_date"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "account_id"?: string | null,"closed_at"?: string | null,"created_at"?: string,"creditor"?: string,"household_id"?: string | null,"id"?: string,"interest_rate"?: number,"monthly_rate_cents"?: number,"next_due_date"?: string | null,"note"?: string | null,"original_cents"?: number,"owner_id"?: string,"start_date"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "debts_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["account_id"]
    },{
      foreignKeyName: "debts_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "debts_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"documents": {
                  Row: {
                    "cancel_by": string | null,"category": Database["public"]['Enums']["document_category"],"created_at": string,"expires_on": string | null,"folder": string | null,"household_id": string | null,"id": string,"mime_type": string,"note": string | null,"owner_id": string,"reminder_at": string | null,"search": unknown,"size_bytes": number,"storage_path": string,"tags": (string)[],"title": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_by"?: string | null,"category"?: Database["public"]['Enums']["document_category"],"created_at"?: string,"expires_on"?: string | null,"folder"?: string | null,"household_id"?: string | null,"id"?: string,"mime_type": string,"note"?: string | null,"owner_id": string,"reminder_at"?: string | null,"search"?: never,"size_bytes": number,"storage_path": string,"tags"?: (string)[],"title": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "cancel_by"?: string | null,"category"?: Database["public"]['Enums']["document_category"],"created_at"?: string,"expires_on"?: string | null,"folder"?: string | null,"household_id"?: string | null,"id"?: string,"mime_type"?: string,"note"?: string | null,"owner_id"?: string,"reminder_at"?: string | null,"search"?: never,"size_bytes"?: number,"storage_path"?: string,"tags"?: (string)[],"title"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "all_day": boolean,"attendee_ids": (string)[],"calendar_id": string,"category": Database["public"]['Enums']["event_category"],"child_id": string | null,"created_at": string,"description": string | null,"ends_at": string,"exdates": (string)[],"ics_uid": string | null,"id": string,"location": string | null,"owner_id": string,"reminder_minutes": (number)[],"rrule": string | null,"show_busy_in_household": string | null,"starts_at": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "all_day"?: boolean,"attendee_ids"?: (string)[],"calendar_id": string,"category"?: Database["public"]['Enums']["event_category"],"child_id"?: string | null,"created_at"?: string,"description"?: string | null,"ends_at": string,"exdates"?: (string)[],"ics_uid"?: string | null,"id"?: string,"location"?: string | null,"owner_id": string,"reminder_minutes"?: (number)[],"rrule"?: string | null,"show_busy_in_household"?: string | null,"starts_at": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "all_day"?: boolean,"attendee_ids"?: (string)[],"calendar_id"?: string,"category"?: Database["public"]['Enums']["event_category"],"child_id"?: string | null,"created_at"?: string,"description"?: string | null,"ends_at"?: string,"exdates"?: (string)[],"ics_uid"?: string | null,"id"?: string,"location"?: string | null,"owner_id"?: string,"reminder_minutes"?: (number)[],"rrule"?: string | null,"show_busy_in_household"?: string | null,"starts_at"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_calendar_id_fkey"
      columns: ["calendar_id"]
isOneToOne: false
      referencedRelation: "calendars"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_child_fk"
      columns: ["child_id"]
isOneToOne: false
      referencedRelation: "children"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_show_busy_in_household_fkey"
      columns: ["show_busy_in_household"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"expected_income": {
                  Row: {
                    "account_id": string | null,"amount_cents": number,"created_at": string,"expected_on": string,"household_id": string | null,"id": string,"income_type": Database["public"]['Enums']["expected_income_type"],"note": string | null,"owner_id": string,"received_cents": number,"status": Database["public"]['Enums']["expected_income_status"],"title": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"amount_cents": number,"created_at"?: string,"expected_on": string,"household_id"?: string | null,"id"?: string,"income_type"?: Database["public"]['Enums']["expected_income_type"],"note"?: string | null,"owner_id": string,"received_cents"?: number,"status"?: Database["public"]['Enums']["expected_income_status"],"title": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "account_id"?: string | null,"amount_cents"?: number,"created_at"?: string,"expected_on"?: string,"household_id"?: string | null,"id"?: string,"income_type"?: Database["public"]['Enums']["expected_income_type"],"note"?: string | null,"owner_id"?: string,"received_cents"?: number,"status"?: Database["public"]['Enums']["expected_income_status"],"title"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "expected_income_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["account_id"]
    },{
      foreignKeyName: "expected_income_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expected_income_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_splits": {
                  Row: {
                    "id": string,"settled_at": string | null,"share_cents": number,"transaction_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"settled_at"?: string | null,"share_cents": number,"transaction_id": string,"user_id": string
                  }
                  Update: {
                    "id"?: string,"settled_at"?: string | null,"share_cents"?: number,"transaction_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_splits_transaction_id_fkey"
      columns: ["transaction_id"]
isOneToOne: false
      referencedRelation: "transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"fuel_entries": {
                  Row: {
                    "created_at": string,"filled_on": string,"full_tank": boolean,"id": string,"kwh": number | null,"liters": number | null,"odometer_km": number,"owner_id": string,"total_cents": number,"transaction_id": string | null,"vehicle_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"filled_on"?: string,"full_tank"?: boolean,"id"?: string,"kwh"?: number | null,"liters"?: number | null,"odometer_km": number,"owner_id": string,"total_cents": number,"transaction_id"?: string | null,"vehicle_id": string
                  }
                  Update: {
                    "created_at"?: string,"filled_on"?: string,"full_tank"?: boolean,"id"?: string,"kwh"?: number | null,"liters"?: number | null,"odometer_km"?: number,"owner_id"?: string,"total_cents"?: number,"transaction_id"?: string | null,"vehicle_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fuel_entries_transaction_id_fkey"
      columns: ["transaction_id"]
isOneToOne: false
      referencedRelation: "transactions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fuel_entries_vehicle_id_fkey"
      columns: ["vehicle_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id"]
    }
                  ]
                },"goal_updates": {
                  Row: {
                    "goal_id": string,"id": string,"note": string | null,"recorded_at": string,"user_id": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "goal_id": string,"id"?: string,"note"?: string | null,"recorded_at"?: string,"user_id": string,"value": number
                  }
                  Update: {
                    "goal_id"?: string,"id"?: string,"note"?: string | null,"recorded_at"?: string,"user_id"?: string,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "goal_updates_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    }
                  ]
                },"goals": {
                  Row: {
                    "category": string,"created_at": string,"current_value": number,"description": string | null,"household_id": string | null,"id": string,"owner_id": string,"reminder_at": string | null,"start_date": string,"start_value": number,"status": string,"target_date": string | null,"target_value": number,"title": string,"unit": string | null,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string,"created_at"?: string,"current_value"?: number,"description"?: string | null,"household_id"?: string | null,"id"?: string,"owner_id": string,"reminder_at"?: string | null,"start_date"?: string,"start_value"?: number,"status"?: string,"target_date"?: string | null,"target_value": number,"title": string,"unit"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"current_value"?: number,"description"?: string | null,"household_id"?: string | null,"id"?: string,"owner_id"?: string,"reminder_at"?: string | null,"start_date"?: string,"start_value"?: number,"status"?: string,"target_date"?: string | null,"target_value"?: number,"title"?: string,"unit"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "goals_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"habit_entries": {
                  Row: {
                    "count": number,"entry_date": string,"habit_id": string,"id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "count"?: number,"entry_date"?: string,"habit_id": string,"id"?: string,"user_id": string
                  }
                  Update: {
                    "count"?: number,"entry_date"?: string,"habit_id"?: string,"id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "habit_entries_habit_id_fkey"
      columns: ["habit_id"]
isOneToOne: false
      referencedRelation: "habits"
      referencedColumns: ["id"]
    }
                  ]
                },"habits": {
                  Row: {
                    "archived": boolean,"color": string,"created_at": string,"frequency": string,"household_id": string | null,"icon": string,"id": string,"name": string,"owner_id": string,"target_per_period": number,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"color"?: string,"created_at"?: string,"frequency"?: string,"household_id"?: string | null,"icon"?: string,"id"?: string,"name": string,"owner_id": string,"target_per_period"?: number,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "archived"?: boolean,"color"?: string,"created_at"?: string,"frequency"?: string,"household_id"?: string | null,"icon"?: string,"id"?: string,"name"?: string,"owner_id"?: string,"target_per_period"?: number,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "habits_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"health_entries": {
                  Row: {
                    "activity_type": string | null,"created_at": string,"id": string,"metric": Database["public"]['Enums']["health_metric"],"note": string | null,"owner_id": string,"recorded_at": string,"recorded_on": string,"source": string,"value": number | null,"value2": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_type"?: string | null,"created_at"?: string,"id"?: string,"metric": Database["public"]['Enums']["health_metric"],"note"?: string | null,"owner_id": string,"recorded_at"?: string,"recorded_on"?: string,"source"?: string,"value"?: number | null,"value2"?: number | null
                  }
                  Update: {
                    "activity_type"?: string | null,"created_at"?: string,"id"?: string,"metric"?: Database["public"]['Enums']["health_metric"],"note"?: string | null,"owner_id"?: string,"recorded_at"?: string,"recorded_on"?: string,"source"?: string,"value"?: number | null,"value2"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"household_chores": {
                  Row: {
                    "active": boolean,"category": Database["public"]['Enums']["chore_category"],"created_at": string,"created_by": string | null,"frequency_days": number,"household_id": string,"id": string,"name": string,"next_due": string,"points": number,"rotation_index": number,"rotation_member_ids": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"category"?: Database["public"]['Enums']["chore_category"],"created_at"?: string,"created_by"?: string | null,"frequency_days"?: number,"household_id": string,"id"?: string,"name": string,"next_due"?: string,"points"?: number,"rotation_index"?: number,"rotation_member_ids"?: (string)[]
                  }
                  Update: {
                    "active"?: boolean,"category"?: Database["public"]['Enums']["chore_category"],"created_at"?: string,"created_by"?: string | null,"frequency_days"?: number,"household_id"?: string,"id"?: string,"name"?: string,"next_due"?: string,"points"?: number,"rotation_index"?: number,"rotation_member_ids"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "household_chores_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"household_invitations": {
                  Row: {
                    "code": string,"created_at": string,"created_by": string,"email": string | null,"expires_at": string,"household_id": string,"id": string,"max_uses": number,"revoked_at": string | null,"role": Database["public"]['Enums']["member_role"],"token_hash": string,"use_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"created_by": string,"email"?: string | null,"expires_at": string,"household_id": string,"id"?: string,"max_uses"?: number,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"token_hash": string,"use_count"?: number
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"created_by"?: string,"email"?: string | null,"expires_at"?: string,"household_id"?: string,"id"?: string,"max_uses"?: number,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"token_hash"?: string,"use_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "household_invitations_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"household_members": {
                  Row: {
                    "color": string,"fixed_contribution_cents": number | null,"household_id": string,"id": string,"joined_at": string,"left_at": string | null,"role": Database["public"]['Enums']["member_role"],"split_percent": number | null,"status": Database["public"]['Enums']["member_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"fixed_contribution_cents"?: number | null,"household_id": string,"id"?: string,"joined_at"?: string,"left_at"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"split_percent"?: number | null,"status"?: Database["public"]['Enums']["member_status"],"user_id": string
                  }
                  Update: {
                    "color"?: string,"fixed_contribution_cents"?: number | null,"household_id"?: string,"id"?: string,"joined_at"?: string,"left_at"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"split_percent"?: number | null,"status"?: Database["public"]['Enums']["member_status"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "household_members_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"households": {
                  Row: {
                    "created_at": string,"created_by": string | null,"currency": string,"dashboard_defaults": NonNullable<Json>,"finance_model": Database["public"]['Enums']["finance_model"],"id": string,"name": string,"type": Database["public"]['Enums']["household_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"dashboard_defaults"?: NonNullable<Json>,"finance_model"?: Database["public"]['Enums']["finance_model"],"id"?: string,"name": string,"type"?: Database["public"]['Enums']["household_type"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"dashboard_defaults"?: NonNullable<Json>,"finance_model"?: Database["public"]['Enums']["finance_model"],"id"?: string,"name"?: string,"type"?: Database["public"]['Enums']["household_type"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"inventory": {
                  Row: {
                    "best_before": string | null,"created_at": string,"household_id": string | null,"id": string,"location": string | null,"min_quantity": number | null,"name": string,"owner_id": string,"product_id": string | null,"quantity": number,"unit": string | null,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "best_before"?: string | null,"created_at"?: string,"household_id"?: string | null,"id"?: string,"location"?: string | null,"min_quantity"?: number | null,"name": string,"owner_id": string,"product_id"?: string | null,"quantity"?: number,"unit"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "best_before"?: string | null,"created_at"?: string,"household_id"?: string | null,"id"?: string,"location"?: string | null,"min_quantity"?: number | null,"name"?: string,"owner_id"?: string,"product_id"?: string | null,"quantity"?: number,"unit"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"maintenance_entries": {
                  Row: {
                    "cost_cents": number,"created_at": string,"done_on": string,"id": string,"kind": string,"next_due": string | null,"note": string | null,"odometer_km": number | null,"owner_id": string,"transaction_id": string | null,"vehicle_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_cents"?: number,"created_at"?: string,"done_on"?: string,"id"?: string,"kind": string,"next_due"?: string | null,"note"?: string | null,"odometer_km"?: number | null,"owner_id": string,"transaction_id"?: string | null,"vehicle_id": string
                  }
                  Update: {
                    "cost_cents"?: number,"created_at"?: string,"done_on"?: string,"id"?: string,"kind"?: string,"next_due"?: string | null,"note"?: string | null,"odometer_km"?: number | null,"owner_id"?: string,"transaction_id"?: string | null,"vehicle_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_entries_transaction_id_fkey"
      columns: ["transaction_id"]
isOneToOne: false
      referencedRelation: "transactions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_entries_vehicle_id_fkey"
      columns: ["vehicle_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id"]
    }
                  ]
                },"meal_plans": {
                  Row: {
                    "created_at": string,"household_id": string | null,"id": string,"owner_id": string,"plan_date": string,"recipe_id": string | null,"servings": number,"slot": string,"title": string | null,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"household_id"?: string | null,"id"?: string,"owner_id": string,"plan_date": string,"recipe_id"?: string | null,"servings"?: number,"slot": string,"title"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "created_at"?: string,"household_id"?: string | null,"id"?: string,"owner_id"?: string,"plan_date"?: string,"recipe_id"?: string | null,"servings"?: number,"slot"?: string,"title"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_plans_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_plans_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    }
                  ]
                },"medication_logs": {
                  Row: {
                    "id": string,"medication_id": string,"owner_id": string,"scheduled_for": string | null,"skipped": boolean,"taken_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"medication_id": string,"owner_id": string,"scheduled_for"?: string | null,"skipped"?: boolean,"taken_at"?: string
                  }
                  Update: {
                    "id"?: string,"medication_id"?: string,"owner_id"?: string,"scheduled_for"?: string | null,"skipped"?: boolean,"taken_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "medication_logs_medication_id_fkey"
      columns: ["medication_id"]
isOneToOne: false
      referencedRelation: "medications"
      referencedColumns: ["id"]
    }
                  ]
                },"medications": {
                  Row: {
                    "active": boolean,"created_at": string,"dosage": string | null,"end_date": string | null,"id": string,"name": string,"note": string | null,"owner_id": string,"remind": boolean,"start_date": string,"times_of_day": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"dosage"?: string | null,"end_date"?: string | null,"id"?: string,"name": string,"note"?: string | null,"owner_id": string,"remind"?: boolean,"start_date"?: string,"times_of_day"?: (string)[]
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"dosage"?: string | null,"end_date"?: string | null,"id"?: string,"name"?: string,"note"?: string | null,"owner_id"?: string,"remind"?: boolean,"start_date"?: string,"times_of_day"?: (string)[]
                  }
                  Relationships: [
                    
                  ]
                },"milestones": {
                  Row: {
                    "goal_id": string,"id": string,"position": number,"reached_at": string | null,"target_value": number | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "goal_id": string,"id"?: string,"position"?: number,"reached_at"?: string | null,"target_value"?: number | null,"title": string
                  }
                  Update: {
                    "goal_id"?: string,"id"?: string,"position"?: number,"reached_at"?: string | null,"target_value"?: number | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "milestones_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    }
                  ]
                },"mood_entries": {
                  Row: {
                    "created_at": string,"energy": number | null,"entry_date": string,"id": string,"mood": number,"owner_id": string,"sleep_quality": number | null,"stress": number | null,"thoughts": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"energy"?: number | null,"entry_date"?: string,"id"?: string,"mood": number,"owner_id": string,"sleep_quality"?: number | null,"stress"?: number | null,"thoughts"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"energy"?: number | null,"entry_date"?: string,"id"?: string,"mood"?: number,"owner_id"?: string,"sleep_quality"?: number | null,"stress"?: number | null,"thoughts"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notes": {
                  Row: {
                    "body": string,"color": string | null,"created_at": string,"household_id": string | null,"id": string,"owner_id": string,"pinned": boolean,"title": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"color"?: string | null,"created_at"?: string,"household_id"?: string | null,"id"?: string,"owner_id": string,"pinned"?: boolean,"title"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "body"?: string,"color"?: string | null,"created_at"?: string,"household_id"?: string | null,"id"?: string,"owner_id"?: string,"pinned"?: boolean,"title"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "notes_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"dedupe_key": string | null,"household_id": string | null,"id": string,"link": string | null,"read_at": string | null,"title": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"household_id"?: string | null,"id"?: string,"link"?: string | null,"read_at"?: string | null,"title": string,"type": string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"household_id"?: string | null,"id"?: string,"link"?: string | null,"read_at"?: string | null,"title"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"product_prices": {
                  Row: {
                    "created_at": string,"id": string,"observed_on": string,"price_cents": number,"product_id": string,"receipt_id": string | null,"store": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"observed_on"?: string,"price_cents": number,"product_id": string,"receipt_id"?: string | null,"store"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"observed_on"?: string,"price_cents"?: number,"product_id"?: string,"receipt_id"?: string | null,"store"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_prices_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_prices_receipt_id_fkey"
      columns: ["receipt_id"]
isOneToOne: false
      referencedRelation: "shopping_receipts"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "barcode": string | null,"category": string,"created_at": string,"default_unit": string | null,"household_id": string | null,"id": string,"is_favorite": boolean,"is_recurring": boolean,"last_price_cents": number | null,"name": string,"owner_id": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "barcode"?: string | null,"category"?: string,"created_at"?: string,"default_unit"?: string | null,"household_id"?: string | null,"id"?: string,"is_favorite"?: boolean,"is_recurring"?: boolean,"last_price_cents"?: number | null,"name": string,"owner_id": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "barcode"?: string | null,"category"?: string,"created_at"?: string,"default_unit"?: string | null,"household_id"?: string | null,"id"?: string,"is_favorite"?: boolean,"is_recurring"?: boolean,"last_price_cents"?: number | null,"name"?: string,"owner_id"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"birthday": string | null,"color": string,"created_at": string,"display_name": string | null,"first_name": string,"id": string,"last_name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"birthday"?: string | null,"color"?: string,"created_at"?: string,"display_name"?: string | null,"first_name"?: string,"id": string,"last_name"?: string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"birthday"?: string | null,"color"?: string,"created_at"?: string,"display_name"?: string | null,"first_name"?: string,"id"?: string,"last_name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"failures": number,"id": string,"last_success_at": string | null,"p256dh": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"failures"?: number,"id"?: string,"last_success_at"?: string | null,"p256dh": string,"user_agent"?: string | null,"user_id": string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"failures"?: number,"id"?: string,"last_success_at"?: string | null,"p256dh"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"recipe_ingredients": {
                  Row: {
                    "id": string,"name": string,"position": number,"product_id": string | null,"quantity": number | null,"recipe_id": string,"unit": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name": string,"position"?: number,"product_id"?: string | null,"quantity"?: number | null,"recipe_id": string,"unit"?: string | null
                  }
                  Update: {
                    "id"?: string,"name"?: string,"position"?: number,"product_id"?: string | null,"quantity"?: number | null,"recipe_id"?: string,"unit"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipe_ingredients_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    }
                  ]
                },"recipes": {
                  Row: {
                    "created_at": string,"est_cost_cents": number | null,"household_id": string | null,"id": string,"instructions": string | null,"is_favorite": boolean,"owner_id": string,"prep_minutes": number | null,"servings": number,"tags": (string)[],"title": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"est_cost_cents"?: number | null,"household_id"?: string | null,"id"?: string,"instructions"?: string | null,"is_favorite"?: boolean,"owner_id": string,"prep_minutes"?: number | null,"servings"?: number,"tags"?: (string)[],"title": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "created_at"?: string,"est_cost_cents"?: number | null,"household_id"?: string | null,"id"?: string,"instructions"?: string | null,"is_favorite"?: boolean,"owner_id"?: string,"prep_minutes"?: number | null,"servings"?: number,"tags"?: (string)[],"title"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipes_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"recurring_transactions": {
                  Row: {
                    "account_id": string,"active": boolean,"amount_cents": number,"category_id": string | null,"contract_end": string | null,"created_at": string,"end_date": string | null,"frequency": Database["public"]['Enums']["recurrence_freq"],"id": string,"interval_count": number,"is_certain": boolean,"kind": Database["public"]['Enums']["tx_kind"],"name": string,"note": string | null,"notice_months": number | null,"notice_period": string | null,"obligation_type": Database["public"]['Enums']["obligation_type"],"owner_id": string,"start_date": string,"updated_at": string,"vehicle_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"active"?: boolean,"amount_cents": number,"category_id"?: string | null,"contract_end"?: string | null,"created_at"?: string,"end_date"?: string | null,"frequency"?: Database["public"]['Enums']["recurrence_freq"],"id"?: string,"interval_count"?: number,"is_certain"?: boolean,"kind": Database["public"]['Enums']["tx_kind"],"name": string,"note"?: string | null,"notice_months"?: number | null,"notice_period"?: string | null,"obligation_type"?: Database["public"]['Enums']["obligation_type"],"owner_id": string,"start_date": string,"updated_at"?: string,"vehicle_id"?: string | null
                  }
                  Update: {
                    "account_id"?: string,"active"?: boolean,"amount_cents"?: number,"category_id"?: string | null,"contract_end"?: string | null,"created_at"?: string,"end_date"?: string | null,"frequency"?: Database["public"]['Enums']["recurrence_freq"],"id"?: string,"interval_count"?: number,"is_certain"?: boolean,"kind"?: Database["public"]['Enums']["tx_kind"],"name"?: string,"note"?: string | null,"notice_months"?: number | null,"notice_period"?: string | null,"obligation_type"?: Database["public"]['Enums']["obligation_type"],"owner_id"?: string,"start_date"?: string,"updated_at"?: string,"vehicle_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "recurring_transactions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["account_id"]
    },{
      foreignKeyName: "recurring_transactions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recurring_transactions_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "transaction_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recurring_transactions_vehicle_id_fkey"
      columns: ["vehicle_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id"]
    }
                  ]
                },"resource_shares": {
                  Row: {
                    "created_at": string,"created_by": string,"household_id": string,"id": string,"resource_id": string,"resource_type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"household_id": string,"id"?: string,"resource_id": string,"resource_type": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"household_id"?: string,"id"?: string,"resource_id"?: string,"resource_type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "resource_shares_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"savings_goals": {
                  Row: {
                    "account_id": string | null,"color": string,"created_at": string,"household_id": string | null,"id": string,"name": string,"owner_id": string,"reserved_cents": number,"saved_cents": number,"target_cents": number,"target_date": string | null,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"color"?: string,"created_at"?: string,"household_id"?: string | null,"id"?: string,"name": string,"owner_id": string,"reserved_cents"?: number,"saved_cents"?: number,"target_cents": number,"target_date"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "account_id"?: string | null,"color"?: string,"created_at"?: string,"household_id"?: string | null,"id"?: string,"name"?: string,"owner_id"?: string,"reserved_cents"?: number,"saved_cents"?: number,"target_cents"?: number,"target_date"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "savings_goals_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["account_id"]
    },{
      foreignKeyName: "savings_goals_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "savings_goals_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"shopping_items": {
                  Row: {
                    "actual_price_cents": number | null,"added_by": string | null,"category": string,"checked": boolean,"checked_at": string | null,"checked_by": string | null,"created_at": string,"est_price_cents": number | null,"id": string,"list_id": string,"name": string,"note": string | null,"position": number,"product_id": string | null,"quantity": number,"receipt_id": string | null,"unit": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actual_price_cents"?: number | null,"added_by"?: string | null,"category"?: string,"checked"?: boolean,"checked_at"?: string | null,"checked_by"?: string | null,"created_at"?: string,"est_price_cents"?: number | null,"id"?: string,"list_id": string,"name": string,"note"?: string | null,"position"?: number,"product_id"?: string | null,"quantity"?: number,"receipt_id"?: string | null,"unit"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "actual_price_cents"?: number | null,"added_by"?: string | null,"category"?: string,"checked"?: boolean,"checked_at"?: string | null,"checked_by"?: string | null,"created_at"?: string,"est_price_cents"?: number | null,"id"?: string,"list_id"?: string,"name"?: string,"note"?: string | null,"position"?: number,"product_id"?: string | null,"quantity"?: number,"receipt_id"?: string | null,"unit"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shopping_items_list_id_fkey"
      columns: ["list_id"]
isOneToOne: false
      referencedRelation: "shopping_lists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_items_receipt_id_fkey"
      columns: ["receipt_id"]
isOneToOne: false
      referencedRelation: "shopping_receipts"
      referencedColumns: ["id"]
    }
                  ]
                },"shopping_lists": {
                  Row: {
                    "archived": boolean,"budget_cents": number | null,"created_at": string,"household_id": string | null,"id": string,"name": string,"owner_id": string,"position": number,"store": string | null,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"budget_cents"?: number | null,"created_at"?: string,"household_id"?: string | null,"id"?: string,"name": string,"owner_id": string,"position"?: number,"store"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "archived"?: boolean,"budget_cents"?: number | null,"created_at"?: string,"household_id"?: string | null,"id"?: string,"name"?: string,"owner_id"?: string,"position"?: number,"store"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "shopping_lists_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"shopping_receipts": {
                  Row: {
                    "created_at": string,"document_id": string | null,"household_id": string | null,"id": string,"idempotency_key": string,"items": NonNullable<Json>,"list_id": string | null,"owner_id": string,"purchased_at": string,"store": string | null,"total_cents": number,"transaction_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"document_id"?: string | null,"household_id"?: string | null,"id"?: string,"idempotency_key": string,"items"?: NonNullable<Json>,"list_id"?: string | null,"owner_id": string,"purchased_at"?: string,"store"?: string | null,"total_cents": number,"transaction_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"document_id"?: string | null,"household_id"?: string | null,"id"?: string,"idempotency_key"?: string,"items"?: NonNullable<Json>,"list_id"?: string | null,"owner_id"?: string,"purchased_at"?: string,"store"?: string | null,"total_cents"?: number,"transaction_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "receipts_doc_fk"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_receipts_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_receipts_list_id_fkey"
      columns: ["list_id"]
isOneToOne: false
      referencedRelation: "shopping_lists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_receipts_transaction_id_fkey"
      columns: ["transaction_id"]
isOneToOne: false
      referencedRelation: "transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"subtasks": {
                  Row: {
                    "created_at": string,"done": boolean,"id": string,"position": number,"task_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"done"?: boolean,"id"?: string,"position"?: number,"task_id": string,"title": string
                  }
                  Update: {
                    "created_at"?: string,"done"?: boolean,"id"?: string,"position"?: number,"task_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subtasks_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_comments": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"id": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"body": string,"created_at"?: string,"id"?: string,"task_id": string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"id"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_comments_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "assignee_id": string | null,"chore_id": string | null,"completed_at": string | null,"completed_by": string | null,"created_at": string,"description": string | null,"due_at": string | null,"household_id": string | null,"id": string,"owner_id": string,"position": number,"priority": Database["public"]['Enums']["task_priority"],"project": string | null,"reminder_at": string | null,"rrule": string | null,"status": Database["public"]['Enums']["task_status"],"title": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "assignee_id"?: string | null,"chore_id"?: string | null,"completed_at"?: string | null,"completed_by"?: string | null,"created_at"?: string,"description"?: string | null,"due_at"?: string | null,"household_id"?: string | null,"id"?: string,"owner_id": string,"position"?: number,"priority"?: Database["public"]['Enums']["task_priority"],"project"?: string | null,"reminder_at"?: string | null,"rrule"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "assignee_id"?: string | null,"chore_id"?: string | null,"completed_at"?: string | null,"completed_by"?: string | null,"created_at"?: string,"description"?: string | null,"due_at"?: string | null,"household_id"?: string | null,"id"?: string,"owner_id"?: string,"position"?: number,"priority"?: Database["public"]['Enums']["task_priority"],"project"?: string | null,"reminder_at"?: string | null,"rrule"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_chore_fk"
      columns: ["chore_id"]
isOneToOne: false
      referencedRelation: "household_chores"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"transaction_categories": {
                  Row: {
                    "color": string,"created_at": string,"household_id": string | null,"icon": string,"id": string,"is_system": boolean,"kind": string,"name": string,"owner_id": string | null,"parent_id": string | null,"slug": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"household_id"?: string | null,"icon"?: string,"id"?: string,"is_system"?: boolean,"kind": string,"name": string,"owner_id"?: string | null,"parent_id"?: string | null,"slug"?: string | null
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"household_id"?: string | null,"icon"?: string,"id"?: string,"is_system"?: boolean,"kind"?: string,"name"?: string,"owner_id"?: string | null,"parent_id"?: string | null,"slug"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "transaction_categories_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transaction_categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "transaction_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"transactions": {
                  Row: {
                    "account_id": string,"amount_cents": number,"booked_on": string,"category_id": string | null,"counterparty": string | null,"created_at": string,"description": string,"id": string,"idempotency_key": string | null,"kind": Database["public"]['Enums']["tx_kind"],"note": string | null,"owner_id": string,"receipt_document_id": string | null,"recurring_due_date": string | null,"recurring_id": string | null,"related_transaction_id": string | null,"source": string,"status": Database["public"]['Enums']["tx_status"],"transfer_group_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"amount_cents": number,"booked_on"?: string,"category_id"?: string | null,"counterparty"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"idempotency_key"?: string | null,"kind": Database["public"]['Enums']["tx_kind"],"note"?: string | null,"owner_id": string,"receipt_document_id"?: string | null,"recurring_due_date"?: string | null,"recurring_id"?: string | null,"related_transaction_id"?: string | null,"source"?: string,"status"?: Database["public"]['Enums']["tx_status"],"transfer_group_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "account_id"?: string,"amount_cents"?: number,"booked_on"?: string,"category_id"?: string | null,"counterparty"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"idempotency_key"?: string | null,"kind"?: Database["public"]['Enums']["tx_kind"],"note"?: string | null,"owner_id"?: string,"receipt_document_id"?: string | null,"recurring_due_date"?: string | null,"recurring_id"?: string | null,"related_transaction_id"?: string | null,"source"?: string,"status"?: Database["public"]['Enums']["tx_status"],"transfer_group_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "transactions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["account_id"]
    },{
      foreignKeyName: "transactions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "transaction_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_receipt_doc_fk"
      columns: ["receipt_document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_recurring_id_fkey"
      columns: ["recurring_id"]
isOneToOne: false
      referencedRelation: "recurring_transactions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_related_transaction_id_fkey"
      columns: ["related_transaction_id"]
isOneToOne: false
      referencedRelation: "transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"trips": {
                  Row: {
                    "budget_cents": number | null,"created_at": string,"destination": string | null,"ends_on": string,"household_id": string | null,"id": string,"notes": string | null,"owner_id": string,"starts_on": string,"title": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "budget_cents"?: number | null,"created_at"?: string,"destination"?: string | null,"ends_on": string,"household_id"?: string | null,"id"?: string,"notes"?: string | null,"owner_id": string,"starts_on": string,"title": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "budget_cents"?: number | null,"created_at"?: string,"destination"?: string | null,"ends_on"?: string,"household_id"?: string | null,"id"?: string,"notes"?: string | null,"owner_id"?: string,"starts_on"?: string,"title"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "trips_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"user_settings": {
                  Row: {
                    "accent": string,"active_household_id": string | null,"ai_consent": boolean,"ai_consent_at": string | null,"created_at": string,"currency": string,"date_format": string,"enabled_modules": (string)[],"federal_state": string,"finance_month_start_day": number,"locale": string,"nav_order": (string)[],"notification_prefs": NonNullable<Json>,"onboarding_completed_at": string | null,"onboarding_step": number,"reduced_motion": boolean,"theme": string,"time_format": string,"timezone": string,"updated_at": string,"user_id": string,"week_start": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accent"?: string,"active_household_id"?: string | null,"ai_consent"?: boolean,"ai_consent_at"?: string | null,"created_at"?: string,"currency"?: string,"date_format"?: string,"enabled_modules"?: (string)[],"federal_state"?: string,"finance_month_start_day"?: number,"locale"?: string,"nav_order"?: (string)[],"notification_prefs"?: NonNullable<Json>,"onboarding_completed_at"?: string | null,"onboarding_step"?: number,"reduced_motion"?: boolean,"theme"?: string,"time_format"?: string,"timezone"?: string,"updated_at"?: string,"user_id": string,"week_start"?: number
                  }
                  Update: {
                    "accent"?: string,"active_household_id"?: string | null,"ai_consent"?: boolean,"ai_consent_at"?: string | null,"created_at"?: string,"currency"?: string,"date_format"?: string,"enabled_modules"?: (string)[],"federal_state"?: string,"finance_month_start_day"?: number,"locale"?: string,"nav_order"?: (string)[],"notification_prefs"?: NonNullable<Json>,"onboarding_completed_at"?: string | null,"onboarding_step"?: number,"reduced_motion"?: boolean,"theme"?: string,"time_format"?: string,"timezone"?: string,"updated_at"?: string,"user_id"?: string,"week_start"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_settings_active_household_fk"
      columns: ["active_household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"vehicles": {
                  Row: {
                    "archived": boolean,"created_at": string,"fuel_type": string,"household_id": string | null,"hu_due": string | null,"id": string,"initial_odometer_km": number,"insurance_yearly_cents": number | null,"make": string | null,"model": string | null,"name": string,"owner_id": string,"plate": string | null,"service_due": string | null,"service_due_km": number | null,"tax_yearly_cents": number | null,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"created_at"?: string,"fuel_type"?: string,"household_id"?: string | null,"hu_due"?: string | null,"id"?: string,"initial_odometer_km"?: number,"insurance_yearly_cents"?: number | null,"make"?: string | null,"model"?: string | null,"name": string,"owner_id": string,"plate"?: string | null,"service_due"?: string | null,"service_due_km"?: number | null,"tax_yearly_cents"?: number | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "archived"?: boolean,"created_at"?: string,"fuel_type"?: string,"household_id"?: string | null,"hu_due"?: string | null,"id"?: string,"initial_odometer_km"?: number,"insurance_yearly_cents"?: number | null,"make"?: string | null,"model"?: string | null,"name"?: string,"owner_id"?: string,"plate"?: string | null,"service_due"?: string | null,"service_due_km"?: number | null,"tax_yearly_cents"?: number | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehicles_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "account_balances": {
                  Row: {
                    "account_id": string,"archived": boolean,"balance_cents": number | null,"credit_limit_cents": number | null,"household_id": string | null,"is_liquid": boolean,"name": string,"owner_id": string,"pending_cents": number | null,"type": Database["public"]['Enums']["account_type"],"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "accounts_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_code"?: string,"p_token"?: string }; Returns: string
                           },
"add_missing_ingredients":
{ Args: { "p_from": string,"p_household"?: string,"p_list": string,"p_to": string }; Returns: number
                           },
"change_member_role":
{ Args: { "p_household": string,"p_role": Database["public"]['Enums']["member_role"],"p_user": string }; Returns: undefined
                           },
"check_rate_limit":
{ Args: { "p_key": string,"p_max": number,"p_window_seconds": number }; Returns: boolean
                           },
"claim_my_email_invitations":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"complete_shopping":
{ Args: { "p_account"?: string,"p_category"?: string,"p_idempotency_key": string,"p_list": string,"p_store"?: string,"p_total_cents": number }; Returns: string
                           },
"contract_cancel_deadline":
{ Args: { "p_end": string,"p_notice_months": number,"p_today"?: string }; Returns: string
                           },
"create_email_invitation":
{ Args: { "p_email": string,"p_household": string,"p_role"?: Database["public"]['Enums']["member_role"] }; Returns: string
                           },
"create_household":
{ Args: { "p_finance_model"?: Database["public"]['Enums']["finance_model"],"p_name": string,"p_type"?: Database["public"]['Enums']["household_type"] }; Returns: string
                           },
"create_invitation":
{ Args: { "p_household": string,"p_max_uses"?: number,"p_role"?: Database["public"]['Enums']["member_role"],"p_ttl_hours"?: number }; Returns: {
              "code": string,"expires_at": string,"invitation_id": string,"token": string
            }[]
                           },
"create_transfer":
{ Args: { "p_amount_cents": number,"p_booked_on"?: string,"p_description"?: string,"p_from": string,"p_idempotency_key"?: string,"p_to": string }; Returns: string
                           },
"delete_household":
{ Args: { "p_confirm_name": string,"p_household": string }; Returns: undefined
                           },
"generate_my_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"household_busy_slots":
{ Args: { "p_from": string,"p_household": string,"p_to": string }; Returns: {
              "all_day": boolean,"ends_at": string,"event_id": string,"exdates": (string)[],"rrule": string,"starts_at": string,"user_id": string
            }[]
                           },
"household_directory":
{ Args: { "p_household": string }; Returns: {
              "avatar_path": string,"color": string,"display_name": string,"first_name": string,"joined_at": string,"role": Database["public"]['Enums']["member_role"],"user_id": string
            }[]
                           },
"leave_household":
{ Args: { "p_household": string }; Returns: undefined
                           },
"mark_all_notifications_read":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"my_sessions":
{ Args: Record<PropertyKey, never>; Returns: {
              "aal": string,"created_at": string,"id": string,"ip": string,"updated_at": string,"user_agent": string
            }[]
                           },
"notify_budget_level":
{ Args: { "p_budget": string,"p_level": number,"p_period_key": string,"p_spent_cents": number }; Returns: undefined
                           },
"prepare_account_deletion":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"preview_invitation":
{ Args: { "p_code"?: string,"p_token"?: string }; Returns: {
              "expires_at": string,"household_name": string,"role": Database["public"]['Enums']["member_role"]
            }[]
                           },
"receive_expected_income":
{ Args: { "p_account": string,"p_amount_cents": number,"p_booked_on"?: string,"p_id": string,"p_idempotency_key"?: string }; Returns: string
                           },
"register_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string,"p_user_agent"?: string }; Returns: undefined
                           },
"remove_member":
{ Args: { "p_household": string,"p_user": string }; Returns: undefined
                           },
"restock_from_receipt":
{ Args: { "p_receipt": string }; Returns: number
                           },
"revoke_invitation":
{ Args: { "p_invitation": string }; Returns: undefined
                           },
"revoke_session":
{ Args: { "p_session": string }; Returns: undefined
                           },
"rotate_chore":
{ Args: { "p_chore": string }; Returns: string
                           },
"share_resource":
{ Args: { "p_id": string,"p_type": string,"p_users": (string)[] }; Returns: undefined
                           },
"transfer_ownership":
{ Args: { "p_household": string,"p_new_owner": string }; Returns: undefined
                           }
          }
          Enums: {
            "account_type": "checking"|"savings"|"call_money"|"cash"|"credit_card"|"paypal"|"custom","budget_period": "weekly"|"monthly"|"yearly"|"custom","chore_category": "cleaning"|"laundry"|"trash"|"bathroom"|"kitchen"|"shopping"|"childcare"|"custom","document_category": "contracts"|"invoices"|"insurance"|"authorities"|"taxes"|"work"|"health"|"vehicles"|"children"|"warranties"|"other","event_category": "appointment"|"doctor"|"kids"|"work"|"shift"|"vacation"|"birthday"|"family"|"couple"|"other","expected_income_status": "planned"|"applied"|"processing"|"confirmed"|"partially_received"|"received"|"rejected"|"overdue","expected_income_type": "salary"|"child_benefit"|"child_supplement"|"tax_refund"|"repayment"|"receivable"|"other","finance_model": "shared_pool"|"separate"|"split_50_50"|"income_based"|"custom_percent"|"fixed_contribution"|"per_bill","health_metric": "height_cm"|"weight_kg"|"body_fat_pct"|"blood_pressure"|"resting_hr"|"steps"|"sleep_hours"|"sleep_quality"|"water_ml"|"stress"|"energy"|"activity_min"|"symptom"|"sick_day","household_type": "single"|"couple"|"family"|"flatshare"|"patchwork","member_role": "owner"|"admin"|"adult"|"teen"|"child"|"guest","member_status": "active"|"left"|"removed","obligation_type": "rent"|"electricity"|"gas"|"internet"|"mobile"|"insurance"|"vehicle"|"streaming"|"membership"|"loan"|"subscription"|"salary"|"child_benefit"|"custom","recurrence_freq": "weekly"|"monthly"|"quarterly"|"half_yearly"|"yearly","task_priority": "low"|"medium"|"high"|"urgent","task_status": "open"|"in_progress"|"done","tx_kind": "income"|"expense"|"transfer"|"refund","tx_status": "pending"|"posted","visibility": "private"|"household"|"members"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "account_type": ["checking", "savings", "call_money", "cash", "credit_card", "paypal", "custom"],"budget_period": ["weekly", "monthly", "yearly", "custom"],"chore_category": ["cleaning", "laundry", "trash", "bathroom", "kitchen", "shopping", "childcare", "custom"],"document_category": ["contracts", "invoices", "insurance", "authorities", "taxes", "work", "health", "vehicles", "children", "warranties", "other"],"event_category": ["appointment", "doctor", "kids", "work", "shift", "vacation", "birthday", "family", "couple", "other"],"expected_income_status": ["planned", "applied", "processing", "confirmed", "partially_received", "received", "rejected", "overdue"],"expected_income_type": ["salary", "child_benefit", "child_supplement", "tax_refund", "repayment", "receivable", "other"],"finance_model": ["shared_pool", "separate", "split_50_50", "income_based", "custom_percent", "fixed_contribution", "per_bill"],"health_metric": ["height_cm", "weight_kg", "body_fat_pct", "blood_pressure", "resting_hr", "steps", "sleep_hours", "sleep_quality", "water_ml", "stress", "energy", "activity_min", "symptom", "sick_day"],"household_type": ["single", "couple", "family", "flatshare", "patchwork"],"member_role": ["owner", "admin", "adult", "teen", "child", "guest"],"member_status": ["active", "left", "removed"],"obligation_type": ["rent", "electricity", "gas", "internet", "mobile", "insurance", "vehicle", "streaming", "membership", "loan", "subscription", "salary", "child_benefit", "custom"],"recurrence_freq": ["weekly", "monthly", "quarterly", "half_yearly", "yearly"],"task_priority": ["low", "medium", "high", "urgent"],"task_status": ["open", "in_progress", "done"],"tx_kind": ["income", "expense", "transfer", "refund"],"tx_status": ["pending", "posted"],"visibility": ["private", "household", "members"]
          }
        }
} as const
