/**
 * Database types for the `public` schema.
 *
 * This file is hand-maintained to mirror `supabase/migrations/0001_schema.sql`
 * so the app is fully typed before a Supabase project exists. Once your
 * project is live, regenerate it with the Supabase CLI:
 *
 *   npx supabase gen types typescript --project-id <project-ref> --schema public > types/database.ts
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Relationship = {
  foreignKeyName: string;
  columns: string[];
  isOneToOne: boolean;
  referencedRelation: string;
  referencedColumns: string[];
};

type TableDef<
  Row,
  Insert,
  Update,
  Relationships extends Relationship[] = [],
> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: Relationships;
};

export type Database = {
  public: {
    Tables: {
      analytics_events: TableDef<
        {
          id: number;
          event_name: string;
          visitor_id: string;
          session_id: string;
          path: string;
          product_id: string | null;
          product_slug: string | null;
          value_cents: number | null;
          quantity: number | null;
          properties: Json;
          order_id: string | null;
          referrer_host: string | null;
          utm_source: string | null;
          utm_medium: string | null;
          utm_campaign: string | null;
          device: string | null;
          created_at: string;
        },
        {
          id?: number;
          event_name: string;
          visitor_id: string;
          session_id: string;
          path: string;
          product_id?: string | null;
          product_slug?: string | null;
          value_cents?: number | null;
          quantity?: number | null;
          properties?: Json;
          order_id?: string | null;
          referrer_host?: string | null;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          device?: string | null;
          created_at?: string;
        },
        {
          id?: number;
          event_name?: string;
          visitor_id?: string;
          session_id?: string;
          path?: string;
          product_id?: string | null;
          product_slug?: string | null;
          value_cents?: number | null;
          quantity?: number | null;
          properties?: Json;
          order_id?: string | null;
          referrer_host?: string | null;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          device?: string | null;
          created_at?: string;
        }
      >;
      admin_audit_log: TableDef<
        {
          id: string;
          actor_type: string;
          actor_id: string | null;
          actor_email: string | null;
          actor_name: string;
          action: string;
          entity_type: string;
          entity_id: string | null;
          summary: string;
          created_at: string;
        },
        {
          id?: string;
          actor_type: string;
          actor_id?: string | null;
          actor_email?: string | null;
          actor_name: string;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          summary: string;
          created_at?: string;
        },
        {
          id?: string;
          actor_type?: string;
          actor_id?: string | null;
          actor_email?: string | null;
          actor_name?: string;
          action?: string;
          entity_type?: string;
          entity_id?: string | null;
          summary?: string;
          created_at?: string;
        }
      >;

      categories: TableDef<
        {
          id: string;
          slug: string;
          name: string;
          description: string | null;
          image_path: string | null;
          sort_order: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          slug: string;
          name: string;
          description?: string | null;
          image_path?: string | null;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          slug?: string;
          name?: string;
          description?: string | null;
          image_path?: string | null;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        }
      >;

      contact_messages: TableDef<
        {
          id: string;
          name: string;
          email: string | null;
          phone: string | null;
          subject: string | null;
          message: string;
          status: Database["public"]["Enums"]["contact_status"];
          created_at: string;
        },
        {
          id?: string;
          name: string;
          email?: string | null;
          phone?: string | null;
          subject?: string | null;
          message: string;
          status?: Database["public"]["Enums"]["contact_status"];
          created_at?: string;
        },
        {
          id?: string;
          name?: string;
          email?: string | null;
          phone?: string | null;
          subject?: string | null;
          message?: string;
          status?: Database["public"]["Enums"]["contact_status"];
          created_at?: string;
        }
      >;

      design_assets: TableDef<
        {
          id: string;
          design_id: string;
          user_id: string;
          side: Database["public"]["Enums"]["print_side"];
          storage_path: string;
          original_filename: string | null;
          mime_type: string;
          file_size_bytes: number;
          width_px: number;
          height_px: number;
          quality: Database["public"]["Enums"]["design_quality"];
          created_at: string;
        },
        {
          id?: string;
          design_id: string;
          user_id?: string;
          side?: Database["public"]["Enums"]["print_side"];
          storage_path: string;
          original_filename?: string | null;
          mime_type: string;
          file_size_bytes: number;
          width_px: number;
          height_px: number;
          quality?: Database["public"]["Enums"]["design_quality"];
          created_at?: string;
        },
        {
          id?: string;
          design_id?: string;
          user_id?: string;
          side?: Database["public"]["Enums"]["print_side"];
          storage_path?: string;
          original_filename?: string | null;
          mime_type?: string;
          file_size_bytes?: number;
          width_px?: number;
          height_px?: number;
          quality?: Database["public"]["Enums"]["design_quality"];
          created_at?: string;
        },
        [
          {
            foreignKeyName: "design_assets_design_id_fkey";
            columns: ["design_id"];
            isOneToOne: false;
            referencedRelation: "designs";
            referencedColumns: ["id"];
          },
        ]
      >;

      designs: TableDef<
        {
          id: string;
          user_id: string;
          name: string | null;
          blank_product_id: string | null;
          blank_color_id: string | null;
          garment_color_hex: string;
          canvas_state: Json;
          status: Database["public"]["Enums"]["design_status"];
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id?: string;
          name?: string | null;
          blank_product_id?: string | null;
          blank_color_id?: string | null;
          garment_color_hex?: string;
          canvas_state?: Json;
          status?: Database["public"]["Enums"]["design_status"];
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          name?: string | null;
          blank_product_id?: string | null;
          blank_color_id?: string | null;
          garment_color_hex?: string;
          canvas_state?: Json;
          status?: Database["public"]["Enums"]["design_status"];
          created_at?: string;
          updated_at?: string;
        },
        [
          {
            foreignKeyName: "designs_blank_product_id_fkey";
            columns: ["blank_product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "designs_blank_color_id_fkey";
            columns: ["blank_color_id"];
            isOneToOne: false;
            referencedRelation: "product_colors";
            referencedColumns: ["id"];
          },
        ]
      >;

      order_item_files: TableDef<
        {
          id: string;
          order_item_id: string;
          file_role: "preview" | "original" | "print_artwork";
          side: Database["public"]["Enums"]["print_side"] | null;
          storage_bucket: string;
          storage_path: string;
          mime_type: string | null;
          width_px: number | null;
          height_px: number | null;
          file_size_bytes: number | null;
          created_at: string;
        },
        {
          id?: string;
          order_item_id: string;
          file_role: "preview" | "original" | "print_artwork";
          side?: Database["public"]["Enums"]["print_side"] | null;
          storage_bucket: string;
          storage_path: string;
          mime_type?: string | null;
          width_px?: number | null;
          height_px?: number | null;
          file_size_bytes?: number | null;
          created_at?: string;
        },
        {
          id?: string;
          order_item_id?: string;
          file_role?: "preview" | "original" | "print_artwork";
          side?: Database["public"]["Enums"]["print_side"] | null;
          storage_bucket?: string;
          storage_path?: string;
          mime_type?: string | null;
          width_px?: number | null;
          height_px?: number | null;
          file_size_bytes?: number | null;
          created_at?: string;
        },
        [
          {
            foreignKeyName: "order_item_files_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
        ]
      >;

      order_items: TableDef<
        {
          id: string;
          order_id: string;
          kind: Database["public"]["Enums"]["order_item_kind"];
          product_id: string | null;
          variant_id: string | null;
          design_id: string | null;
          product_title: string;
          garment_type: Database["public"]["Enums"]["garment_type"];
          color_name: string;
          color_hex: string;
          size: Database["public"]["Enums"]["apparel_size"];
          quantity: number;
          unit_price: number;
          line_total: number;
          print_file_path: string | null;
          design_snapshot: Json | null;
          created_at: string;
        },
        {
          id?: string;
          order_id: string;
          kind: Database["public"]["Enums"]["order_item_kind"];
          product_id?: string | null;
          variant_id?: string | null;
          design_id?: string | null;
          product_title: string;
          garment_type: Database["public"]["Enums"]["garment_type"];
          color_name: string;
          color_hex: string;
          size: Database["public"]["Enums"]["apparel_size"];
          quantity: number;
          unit_price: number;
          line_total: number;
          print_file_path?: string | null;
          design_snapshot?: Json | null;
          created_at?: string;
        },
        {
          id?: string;
          order_id?: string;
          kind?: Database["public"]["Enums"]["order_item_kind"];
          product_id?: string | null;
          variant_id?: string | null;
          design_id?: string | null;
          product_title?: string;
          garment_type?: Database["public"]["Enums"]["garment_type"];
          color_name?: string;
          color_hex?: string;
          size?: Database["public"]["Enums"]["apparel_size"];
          quantity?: number;
          unit_price?: number;
          line_total?: number;
          print_file_path?: string | null;
          design_snapshot?: Json | null;
          created_at?: string;
        },
        [
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_design_id_fkey";
            columns: ["design_id"];
            isOneToOne: false;
            referencedRelation: "designs";
            referencedColumns: ["id"];
          },
        ]
      >;

      orders: TableDef<
        {
          id: string;
          order_number: string;
          user_id: string | null;
          status: Database["public"]["Enums"]["order_status"];
          payment_method: Database["public"]["Enums"]["payment_method"];
          payment_status: Database["public"]["Enums"]["payment_status"];
          currency: string;
          subtotal: number;
          shipping_fee: number;
          discount_total: number;
          total: number;
          deposit_amount: number;
          remaining_amount: number;
          payment_reference: string | null;
          deposit_verified_at: string | null;
          tracking_number: string | null;
          customer_name: string;
          customer_phone: string;
          city: string;
          address_line: string;
          notes: string | null;
          admin_notes: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          order_number?: string;
          user_id?: string | null;
          status?: Database["public"]["Enums"]["order_status"];
          payment_method?: Database["public"]["Enums"]["payment_method"];
          payment_status?: Database["public"]["Enums"]["payment_status"];
          currency?: string;
          subtotal: number;
          shipping_fee?: number;
          discount_total?: number;
          total: number;
          deposit_amount?: number;
          remaining_amount?: number;
          payment_reference?: string | null;
          deposit_verified_at?: string | null;
          tracking_number?: string | null;
          customer_name: string;
          customer_phone: string;
          city: string;
          address_line: string;
          notes?: string | null;
          admin_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          order_number?: string;
          user_id?: string | null;
          status?: Database["public"]["Enums"]["order_status"];
          payment_method?: Database["public"]["Enums"]["payment_method"];
          payment_status?: Database["public"]["Enums"]["payment_status"];
          currency?: string;
          subtotal?: number;
          shipping_fee?: number;
          discount_total?: number;
          total?: number;
          deposit_amount?: number;
          remaining_amount?: number;
          payment_reference?: string | null;
          deposit_verified_at?: string | null;
          tracking_number?: string | null;
          customer_name?: string;
          customer_phone?: string;
          city?: string;
          address_line?: string;
          notes?: string | null;
          admin_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;

      payment_transactions: TableDef<
        {
          id: string;
          order_id: string;
          provider: string;
          provider_reference: string | null;
          amount: number;
          currency: string;
          status: "pending" | "authorized" | "captured" | "failed" | "refunded";
          raw_payload: Json | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          order_id: string;
          provider: string;
          provider_reference?: string | null;
          amount: number;
          currency: string;
          status?: "pending" | "authorized" | "captured" | "failed" | "refunded";
          raw_payload?: Json | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          order_id?: string;
          provider?: string;
          provider_reference?: string | null;
          amount?: number;
          currency?: string;
          status?: "pending" | "authorized" | "captured" | "failed" | "refunded";
          raw_payload?: Json | null;
          created_at?: string;
          updated_at?: string;
        },
        [
          {
            foreignKeyName: "payment_transactions_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ]
      >;

      product_colors: TableDef<
        {
          id: string;
          product_id: string;
          name: string;
          hex_code: string;
          image_path: string | null;
          sort_order: number;
          is_active: boolean;
          created_at: string;
        },
        {
          id?: string;
          product_id: string;
          name: string;
          hex_code: string;
          image_path?: string | null;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
        },
        {
          id?: string;
          product_id?: string;
          name?: string;
          hex_code?: string;
          image_path?: string | null;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
        },
        [
          {
            foreignKeyName: "product_colors_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ]
      >;

      product_images: TableDef<
        {
          id: string;
          product_id: string;
          storage_path: string;
          alt: string | null;
          sort_order: number;
          created_at: string;
        },
        {
          id?: string;
          product_id: string;
          storage_path: string;
          alt?: string | null;
          sort_order?: number;
          created_at?: string;
        },
        {
          id?: string;
          product_id?: string;
          storage_path?: string;
          alt?: string | null;
          sort_order?: number;
          created_at?: string;
        },
        [
          {
            foreignKeyName: "product_images_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ]
      >;

      product_variants: TableDef<
        {
          id: string;
          product_id: string;
          color_id: string;
          size: Database["public"]["Enums"]["apparel_size"];
          sku: string | null;
          price_override: number | null;
          stock_quantity: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          product_id: string;
          color_id: string;
          size: Database["public"]["Enums"]["apparel_size"];
          sku?: string | null;
          price_override?: number | null;
          stock_quantity?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          product_id?: string;
          color_id?: string;
          size?: Database["public"]["Enums"]["apparel_size"];
          sku?: string | null;
          price_override?: number | null;
          stock_quantity?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        [
          {
            foreignKeyName: "product_variants_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_variants_color_fk";
            columns: ["color_id", "product_id"];
            isOneToOne: false;
            referencedRelation: "product_colors";
            referencedColumns: ["id", "product_id"];
          },
        ]
      >;

      products: TableDef<
        {
          id: string;
          slug: string;
          kind: Database["public"]["Enums"]["product_kind"];
          garment_type: Database["public"]["Enums"]["garment_type"];
          category_id: string | null;
          title: string;
          description: string | null;
          base_price: number;
          compare_at_price: number | null;
          print_file_path: string | null;
          tags: string[];
          is_featured: boolean;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          slug: string;
          kind: Database["public"]["Enums"]["product_kind"];
          garment_type: Database["public"]["Enums"]["garment_type"];
          category_id?: string | null;
          title: string;
          description?: string | null;
          base_price: number;
          compare_at_price?: number | null;
          print_file_path?: string | null;
          tags?: string[];
          is_featured?: boolean;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          slug?: string;
          kind?: Database["public"]["Enums"]["product_kind"];
          garment_type?: Database["public"]["Enums"]["garment_type"];
          category_id?: string | null;
          title?: string;
          description?: string | null;
          base_price?: number;
          compare_at_price?: number | null;
          print_file_path?: string | null;
          tags?: string[];
          is_featured?: boolean;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        [
          {
            foreignKeyName: "products_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ]
      >;

      profiles: TableDef<
        {
          id: string;
          full_name: string | null;
          phone: string | null;
          role: Database["public"]["Enums"]["user_role"];
          created_at: string;
          updated_at: string;
        },
        {
          id: string;
          full_name?: string | null;
          phone?: string | null;
          role?: Database["public"]["Enums"]["user_role"];
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          full_name?: string | null;
          phone?: string | null;
          role?: Database["public"]["Enums"]["user_role"];
          created_at?: string;
          updated_at?: string;
        }
      >;

      rate_limits: TableDef<
        {
          bucket: string;
          identifier: string;
          window_start: string;
          count: number;
          updated_at: string;
        },
        {
          bucket: string;
          identifier: string;
          window_start: string;
          count?: number;
          updated_at?: string;
        },
        {
          bucket?: string;
          identifier?: string;
          window_start?: string;
          count?: number;
          updated_at?: string;
        }
      >;

      reviews: TableDef<
        {
          id: string;
          product_id: string | null;
          user_id: string | null;
          author_name: string;
          rating: number;
          title: string | null;
          body: string;
          status: Database["public"]["Enums"]["review_status"];
          is_verified_purchase: boolean;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          product_id?: string | null;
          user_id?: string | null;
          author_name: string;
          rating: number;
          title?: string | null;
          body: string;
          status?: Database["public"]["Enums"]["review_status"];
          is_verified_purchase?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          product_id?: string | null;
          user_id?: string | null;
          author_name?: string;
          rating?: number;
          title?: string | null;
          body?: string;
          status?: Database["public"]["Enums"]["review_status"];
          is_verified_purchase?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        [
          {
            foreignKeyName: "reviews_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ]
      >;

      store_settings: TableDef<
        {
          id: number;
          store_name: string;
          currency: string;
          syp_exchange_rate: number;
          shipping_fee: number;
          free_shipping_threshold: number | null;
          cod_enabled: boolean;
          sham_cash_enabled: boolean;
          sham_cash_deposit_percent: number;
          sham_cash_account_number: string | null;
          sham_cash_account_name: string | null;
          sham_cash_instructions: string | null;
          whatsapp_number: string | null;
          contact_email: string | null;
          contact_phone: string | null;
          updated_at: string;
        },
        {
          id?: number;
          store_name?: string;
          currency?: string;
          syp_exchange_rate?: number;
          shipping_fee?: number;
          free_shipping_threshold?: number | null;
          cod_enabled?: boolean;
          sham_cash_enabled?: boolean;
          sham_cash_deposit_percent?: number;
          sham_cash_account_number?: string | null;
          sham_cash_account_name?: string | null;
          sham_cash_instructions?: string | null;
          whatsapp_number?: string | null;
          contact_email?: string | null;
          contact_phone?: string | null;
          updated_at?: string;
        },
        {
          id?: number;
          store_name?: string;
          currency?: string;
          syp_exchange_rate?: number;
          shipping_fee?: number;
          free_shipping_threshold?: number | null;
          cod_enabled?: boolean;
          sham_cash_enabled?: boolean;
          sham_cash_deposit_percent?: number;
          sham_cash_account_number?: string | null;
          sham_cash_account_name?: string | null;
          sham_cash_instructions?: string | null;
          whatsapp_number?: string | null;
          contact_email?: string | null;
          contact_phone?: string | null;
          updated_at?: string;
        }
      >;

      studio_patterns: TableDef<
        {
          id: string;
          name: string;
          storage_path: string;
          sort_order: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          name: string;
          storage_path: string;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          name?: string;
          storage_path?: string;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        }
      >;
    };

    Views: { [_ in never]: never };

    Functions: {
      consume_rate_limit: {
        Args: {
          p_bucket: string;
          p_identifier: string;
          p_limit: number;
          p_window_seconds: number;
        };
        Returns: Json;
      };
      is_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      place_order: {
        Args: { p_payload: Json };
        Returns: Json;
      };
    };

    Enums: {
      apparel_size: "S" | "M" | "L" | "XL" | "XXL" | "XXXL";
      contact_status: "new" | "read" | "archived";
      design_quality: "ok" | "low" | "unknown";
      design_status: "draft" | "submitted";
      garment_type:
        | "tshirt"
        | "hoodie"
        | "sweatshirt"
        | "longsleeve"
        | "tote"
        | "cap";
      order_item_kind: "ready_made" | "custom";
      order_status:
        | "pending"
        | "confirmed"
        | "in_production"
        | "ready"
        | "shipped"
        | "delivered"
        | "cancelled";
      payment_method: "cod" | "sham_cash";
      payment_status: "unpaid" | "paid" | "refunded" | "failed";
      print_side: "front" | "back";
      product_kind: "ready_made" | "blank";
      review_status: "pending" | "approved" | "rejected";
      user_role: "customer" | "admin";
    };

    CompositeTypes: { [_ in never]: never };
  };
};

/* ---------- Convenience aliases ---------- */

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];

export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];

export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];

export type Enums<T extends keyof Database["public"]["Enums"]> =
  Database["public"]["Enums"][T];
