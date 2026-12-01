"use client";
import Link from "next/link";
import { useState } from "react";
import { useGetAdminMeQuery } from "@/redux/api/wordrama";
import { useListSiteUpdatesQuery,useCreateSiteUpdateMutation,useSaveSiteUpdateMutation,useDeleteSiteUpdateMutation,type AdminUpdate,type UpdateInput } from "@/redux/api/siteUpdates";

const categories = ["NEW_FEATURE","IMPROVEMENT","BUG_FIX","ANNOUNCEMENT"] as const;
const slugify = (s:string) => s.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,120).replace(/-$/, "");
const blank = ():UpdateInput => ({slug:"",title:"",date:new Date().toISOString().slice(0,10),summary:"",category:"ANNOUNCEMENT",content:[],link:null,status:"DRAFT",seo_title:null,seo_description:null});
function message(e:unknown) { return (e as {data?:{message?:string}})?.data?.message || "Request failed. Please try again."; }
export default function AdminSiteUpdatesPage() {
  const me=useGetAdminMeQuery();
  const permissions:string[]=me.data?.data?.permissions ?? [];
  const allowed=permissions.includes("*") || permissions.includes("content:write");
  const list=useListSiteUpdatesQuery(undefined,{skip:!allowed,refetchOnMountOrArgChange:true});
  const [create]=useCreateSiteUpdateMutation(); const [save]=useSaveSiteUpdateMutation(); const [remove]=useDeleteSiteUpdateMutation();
  const [editing,setEditing]=useState<AdminUpdate|null>(null);
  const [form,setForm]=useState<UpdateInput|null>(null);
  const [paragraphs,setParagraphs]=useState("");
  const [preview,setPreview]=useState(false);
  const [query,setQuery]=useState(""); const [filter,setFilter]=useState("ALL");
  const [busy,setBusy]=useState(false); const [notice,setNotice]=useState(""); const [error,setError]=useState("");
  const open=(row?:AdminUpdate)=>{setEditing(row??null);const f=row??blank();setForm({...f});setParagraphs(f.content.join("\n\n"));setPreview(false);setError("");setNotice("");};
  const change=<K extends keyof UpdateInput,>(key:K,value:UpdateInput[K])=>setForm(f=>f?{...f,[key]:value}:f);
  async function persist(status:UpdateInput["status"]) {
    if (!form||busy) return;
    if (status!=="DRAFT" && !window.confirm(status==="PUBLISHED"?"Publish this update publicly?":"Archive this update?") ) return;
    setBusy(true);setError("");setNotice("");
    const body:UpdateInput={slug:form.slug||slugify(form.title),title:form.title,date:form.date,summary:form.summary,category:form.category,content:paragraphs.split(/\n\s*\n/).map(p=>p.trim()).filter(Boolean),link:form.link?.label||form.link?.href?form.link:null,seo_title:form.seo_title||null,seo_description:form.seo_description||null,status};
    try { const result=editing?await save({id:editing.id,body:{...body,revision:editing.revision}}).unwrap():await create(body).unwrap();open(result.data);setNotice("Update saved."); } catch(e){setError(message(e));} finally{setBusy(false);}
  }
  async function deleteDraft(row:AdminUpdate){if(busy||!window.confirm("Permanently delete this never-published draft?"))return;setBusy(true);setError("");try{await remove({id:row.id,revision:row.revision}).unwrap();if(editing?.id===row.id){setForm(null);setEditing(null);}setNotice("Draft deleted.");}catch(e){setError(message(e));}finally{setBusy(false);}}
  const control="w-full rounded-md border bg-background px-3 py-2";
  const button="rounded-md border px-4 py-2 font-medium disabled:opacity-50";
  if(me.isLoading)return <main className="p-6">Checking admin access...</main>;
  if(!allowed)return <main className="p-6"><Link href="/admin">Back to admin</Link><p>Content management access required.</p></main>;
  const rows=list.data?.data??[];
  return <main className="mx-auto max-w-6xl px-6 py-10">
    <Link href="/admin" className="underline">Back to admin</Link>
    <div className="my-5 flex flex-wrap justify-between gap-3"><h1 className="text-3xl font-bold">Site Updates</h1><button className={button} disabled={busy} onClick={()=>open()}>+ New Update</button></div>
    {error&&<p role="alert" className="mb-3 text-red-500">{error}</p>}{notice&&<p role="status" className="mb-3 text-green-600">{notice}</p>}
    <div className="grid gap-3 md:grid-cols-3">{[["Total",rows.length],["Published",rows.filter(r=>r.status==="PUBLISHED").length],["Drafts",rows.filter(r=>r.status==="DRAFT").length]].map(([label,n])=><div key={label} className="rounded-xl border p-4">{label}<div className="text-2xl font-bold">{n}</div></div>)}</div>
    <div className="my-4 flex gap-3"><input aria-label="Search updates" className={control} placeholder="Search updates" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Status filter" className={control} value={filter} onChange={e=>setFilter(e.target.value)}>{["ALL","DRAFT","PUBLISHED","ARCHIVED"].map(s=><option key={s}>{s}</option>)}</select></div>
    {list.isLoading&&<p>Loading updates...</p>}{list.isError&&<p role="alert">Unable to load updates. <button onClick={()=>list.refetch()}>Retry</button></p>}
    <div className="divide-y rounded-xl border">{rows.filter(r=>(filter==="ALL"||r.status===filter)&&`${r.title} ${r.slug}`.toLowerCase().includes(query.toLowerCase())).map(r=><div key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><strong>{r.title}</strong><p className="text-sm">{r.date} · {r.category} · {r.status}</p></div><div className="flex gap-2"><button className={button} disabled={busy} onClick={()=>open(r)}>Edit</button>{r.status==="PUBLISHED"&&<Link className={button} href={`/whats-new/${r.date.slice(0,4)}/${r.slug}`}>View</Link>}{r.status==="DRAFT"&&!r.published_at&&<button className={button} disabled={busy} onClick={()=>deleteDraft(r)}>Delete</button>}</div></div>)}</div>
    {form&&<section className="mt-8 space-y-4 rounded-xl border p-5"><div className="flex justify-between"><h2 className="text-xl font-bold">{editing?"Edit update":"New update"}</h2><button className={button} disabled={busy} onClick={()=>setForm(null)}>Close</button></div><button className={button} onClick={()=>setPreview(v=>!v)}>{preview?"Edit fields":"Preview"}</button>
    {preview?<article className="space-y-4 rounded-lg border p-5"><p>{form.date}</p><h1 className="text-3xl font-bold">{form.title}</h1><p>{form.summary}</p>{paragraphs.split(/\n\s*\n/).map((p,i)=><p key={i}>{p}</p>)}{form.link?.label&&<p className="underline">{form.link.label}</p>}</article>:<fieldset disabled={busy} className="space-y-3">
      <label className="block">Title<input className={control} value={form.title} onChange={e=>change("title",e.target.value)}/></label>
      <label className="block">Slug<input className={control} disabled={!!editing?.published_at} placeholder={slugify(form.title)} value={form.slug} onChange={e=>change("slug",e.target.value)}/></label>
      <label className="block">Publication date<input type="date" className={control} value={form.date} onChange={e=>change("date",e.target.value)}/></label>
      <label className="block">Category<select className={control} value={form.category} onChange={e=>change("category",e.target.value as UpdateInput["category"])}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
      <label className="block">Summary<textarea className={control} rows={3} value={form.summary} onChange={e=>change("summary",e.target.value)}/></label>
      <label className="block">Article (blank line between paragraphs)<textarea className={control} rows={10} value={paragraphs} onChange={e=>setParagraphs(e.target.value)}/></label>
      <label className="block">CTA label<input className={control} value={form.link?.label??""} onChange={e=>change("link",{label:e.target.value,href:form.link?.href??""})}/></label>
      <label className="block">CTA URL<input className={control} value={form.link?.href??""} onChange={e=>change("link",{label:form.link?.label??"",href:e.target.value})}/></label>
      <label className="block">SEO title (optional)<input className={control} value={form.seo_title??""} onChange={e=>change("seo_title",e.target.value)}/></label>
      <label className="block">SEO description (optional)<textarea className={control} value={form.seo_description??""} onChange={e=>change("seo_description",e.target.value)}/></label>
    </fieldset>}
    <div className="flex flex-wrap gap-3"><button className={button} disabled={busy} onClick={()=>{if(form.status!=="PUBLISHED"||window.confirm("Unpublish this article and save as draft?"))void persist("DRAFT");}}>{form.status==="PUBLISHED"?"Unpublish to draft":"Save draft"}</button><button className={button} disabled={busy} onClick={()=>persist("PUBLISHED")}>{form.status==="PUBLISHED"?"Save published changes":"Publish update"}</button>{editing&&editing.status!=="ARCHIVED"&&<button className={button} disabled={busy} onClick={()=>persist("ARCHIVED")}>Archive</button>}</div>
    <p className="text-sm text-muted-foreground">Published changes typically appear within 30–60 seconds. Published URLs cannot be changed.</p></section>}
  </main>;
}
