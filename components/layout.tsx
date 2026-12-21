'use client';

import { Separator } from '@radix-ui/react-separator';
import * as React from 'react';

import { Loader } from '@/components/loader/loader';
import { AppSidebar } from '@/components/sidebar/sidebar';
import { StoreInitializer } from '@/components/store-initializer';
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';

import ProtectedRoute from '@/routes/protected-route';
import { useAppSelector } from '@/store/hooks';
import { useGetAllStoresQuery } from '@/store/services/store';
import { getSelectedStore } from '@/store/slice/storeSlice';

function StoreScopedContent({ children }: { children: React.ReactNode }) {
  const selectedStore = useAppSelector(getSelectedStore);
  const { data: storesData, isLoading: isLoadingStores } =
    useGetAllStoresQuery();
  const hasNoStoreToSelect = !isLoadingStores && !storesData?.data?.length;
  // Store-scoped requests fail until a store is selected, so pages wait for StoreInitializer.
  const isPageReady = Boolean(selectedStore) || hasNoStoreToSelect;

  return isPageReady ? <>{children}</> : <Loader />;
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <StoreInitializer />
      <SidebarProvider>
        <div className='flex h-screen w-screen'>
          <AppSidebar />
          <SidebarInset className='overflow-auto'>
            <header className='flex h-16 shrink-0 items-center gap-2'>
              <div className='flex items-center gap-2 px-4'>
                <SidebarTrigger className='-ml-1' />
                <Separator orientation='vertical' className='mr-2 h-4' />
                {/* <Breadcrumb>
                  <BreadcrumbList>
                    <BreadcrumbItem className='hidden md:block'>
                      <BreadcrumbLink href='#'>
                        Building Your Application
                      </BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator className='hidden md:block' />
                    <BreadcrumbItem>
                      <BreadcrumbPage>Data Fetching</BreadcrumbPage>
                    </BreadcrumbItem>
                  </BreadcrumbList>
                </Breadcrumb> */}
              </div>
            </header>
            {/* Main Content */}
            <div className='w-full'>
              <StoreScopedContent>{children}</StoreScopedContent>
            </div>
          </SidebarInset>
        </div>
      </SidebarProvider>
    </ProtectedRoute>
  );
}
