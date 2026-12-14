import{useMemo}from'react';import{useData}from'../services/store';
export function useMembers(search=''){const{members,loading,addMember,updateMember,reload}=useData();const filtered=useMemo(()=>members.filter(m=>`${m.name} ${m.phone} ${m.memberCode||''}`.toLowerCase().includes(search.toLowerCase())),[members,search]);return{members:filtered,loading,addMember,updateMember,refresh:reload}}
