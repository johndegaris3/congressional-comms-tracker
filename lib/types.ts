export type Member = { id:string; name:string; party:string; state:string; district:string; chamber:string; bio:string; image:string; url:string; updatedAt:string };
export type Statement = { id:string; memberId:string; title:string; body:string; publishedAt:string; precision:'date'|'time'; source:string; url:string; subject:string; verification:string; provenance:string; retrievedAt:string };
export type Data = { members:Member[]; statements:Statement[] };
