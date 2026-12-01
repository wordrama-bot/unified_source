import { wordramaApiV3 } from "./wordrama";
import type { SiteUpdate } from "@/data/site-updates";
export type UpdateInput = Omit<SiteUpdate,"link"> & {
  link: SiteUpdate["link"] | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  seo_title: string | null;
  seo_description: string | null;
};
export type AdminUpdate = UpdateInput & { id: string; revision: number; published_at: string | null; updated_at: string };
const api = wordramaApiV3.enhanceEndpoints({addTagTypes:["SiteUpdates"]}).injectEndpoints({ endpoints: builder => ({
  listSiteUpdates: builder.query<{data:AdminUpdate[]},void>({query:()=>"/api/v3/admin/site-updates",providesTags:["SiteUpdates"]}),
  createSiteUpdate: builder.mutation<{data:AdminUpdate},UpdateInput>({query:body=>({url:"/api/v3/admin/site-updates",method:"POST",body}),invalidatesTags:["SiteUpdates"]}),
  saveSiteUpdate: builder.mutation<{data:AdminUpdate},{id:string;body:UpdateInput & {revision:number}}>({query:({id,body})=>({url:`/api/v3/admin/site-updates/${id}`,method:"PUT",body}),invalidatesTags:["SiteUpdates"]}),
  deleteSiteUpdate: builder.mutation<{data:{id:string}},{id:string;revision:number}>({query:({id,revision})=>({url:`/api/v3/admin/site-updates/${id}`,method:"DELETE",body:{revision}}),invalidatesTags:["SiteUpdates"]}),
})});
export const {useListSiteUpdatesQuery,useCreateSiteUpdateMutation,useSaveSiteUpdateMutation,useDeleteSiteUpdateMutation}=api;
