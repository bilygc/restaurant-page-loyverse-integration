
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
            "loyverse_item_mappings": {
                  Row: {
                    "created_at": string,"id": string,"loyverse_variant_id": string,"menu_item_id": string,"reference_variant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"loyverse_variant_id": string,"menu_item_id": string,"reference_variant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"loyverse_variant_id"?: string,"menu_item_id"?: string,"reference_variant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"loyverse_webhook_events": {
                  Row: {
                    "created_at": string,"id": string,"payload": NonNullable<Json>,"processed": boolean,"receipt_number": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"payload": NonNullable<Json>,"processed"?: boolean,"receipt_number": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"payload"?: NonNullable<Json>,"processed"?: boolean,"receipt_number"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"order_items": {
                  Row: {
                    "created_at": string,"id": string,"item_name": string,"line_note": string | null,"menu_item_id": string | null,"order_id": string,"quantity": number,"unit_price_centavos": number,"updated_at": string,"variant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"item_name": string,"line_note"?: string | null,"menu_item_id"?: string | null,"order_id": string,"quantity"?: number,"unit_price_centavos": number,"updated_at"?: string,"variant_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"item_name"?: string,"line_note"?: string | null,"menu_item_id"?: string | null,"order_id"?: string,"quantity"?: number,"unit_price_centavos"?: number,"updated_at"?: string,"variant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "created_at": string,"dining_option": string | null,"id": string,"kitchen_state": Database["public"]['Enums']["kitchen_state"],"loyverse_receipt_number": string | null,"note": string | null,"origin": Database["public"]['Enums']["order_origin"],"sync_status": Database["public"]['Enums']["sync_status"],"total_centavos": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dining_option"?: string | null,"id"?: string,"kitchen_state"?: Database["public"]['Enums']["kitchen_state"],"loyverse_receipt_number"?: string | null,"note"?: string | null,"origin": Database["public"]['Enums']["order_origin"],"sync_status"?: Database["public"]['Enums']["sync_status"],"total_centavos": number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"dining_option"?: string | null,"id"?: string,"kitchen_state"?: Database["public"]['Enums']["kitchen_state"],"loyverse_receipt_number"?: string | null,"note"?: string | null,"origin"?: Database["public"]['Enums']["order_origin"],"sync_status"?: Database["public"]['Enums']["sync_status"],"total_centavos"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"outbox_jobs": {
                  Row: {
                    "attempts": number,"created_at": string,"id": string,"last_error": string | null,"next_retry_at": string,"order_id": string,"status": Database["public"]['Enums']["outbox_job_status"],"type": Database["public"]['Enums']["outbox_job_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"id"?: string,"last_error"?: string | null,"next_retry_at"?: string,"order_id": string,"status"?: Database["public"]['Enums']["outbox_job_status"],"type"?: Database["public"]['Enums']["outbox_job_type"],"updated_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"id"?: string,"last_error"?: string | null,"next_retry_at"?: string,"order_id"?: string,"status"?: Database["public"]['Enums']["outbox_job_status"],"type"?: Database["public"]['Enums']["outbox_job_type"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "outbox_jobs_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            [_ in never]: never
          }
          Enums: {
            "kitchen_state": "nuevo"|"en_preparacion"|"listo"|"entregado","order_origin": "web"|"pos","outbox_job_status": "pending"|"processing"|"done"|"failed","outbox_job_type": "create_receipt","sync_status": "pending"|"synced"|"failed"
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
            "kitchen_state": ["nuevo", "en_preparacion", "listo", "entregado"],"order_origin": ["web", "pos"],"outbox_job_status": ["pending", "processing", "done", "failed"],"outbox_job_type": ["create_receipt"],"sync_status": ["pending", "synced", "failed"]
          }
        }
} as const
