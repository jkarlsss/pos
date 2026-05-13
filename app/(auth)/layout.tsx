import React from "react";

const AuthLayout = ({children}: {children: React.ReactNode}) => {
  return (
    <div className="grid grid-cols-2 min-h-screen">
      <div className="flex flex-1 justify-center items-center">
        <h1 className="text-4xl font-bold">Welcome to the POS System</h1>
      </div>
      <div className="flex flex-1 justify-center items-center">
        {children}
      </div>
    </div>
  )
}

export default AuthLayout