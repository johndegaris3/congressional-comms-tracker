export function csvCell(v:string) { return '"'+ (/^[=+@\-\t\r]/.test(v) ? "'"+v : v).replaceAll('"','""')+'"'; }
