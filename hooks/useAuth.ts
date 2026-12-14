import{useData}from'../services/store';export function useAuth(){const{session,loading,signIn,signOut}=useData();return{session,loading,signIn,signOut,isAuthenticated:!!session}}
