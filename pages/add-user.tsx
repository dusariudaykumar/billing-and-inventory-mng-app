import { AddUserForm } from '@/components/auth/add-user-form';
import Layout from '@/components/layout';
import Seo from '@/components/seo';
import type { NextPageWithLayout } from '@/types/page-layout';

const Page: NextPageWithLayout = () => {
  return (
    <>
      <Seo templateTitle='Add a user' />
      <div className='flex w-full justify-center p-6 md:p-10'>
        <div className='w-full max-w-sm'>
          <AddUserForm />
        </div>
      </div>
    </>
  );
};

Page.getLayout = (page) => <Layout>{page}</Layout>;

export default Page;
