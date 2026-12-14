import{useData}from'../services/store';export function usePlans(){const{plans,loading,addPlan,reload}=useData();return{plans,loading,addPlan,refresh:reload}}
