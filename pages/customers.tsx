import CustomerTable from '@/components/customer/customer-table';
import Layout from 'components/layout';
import type { NextPageWithLayout } from '@/types/page-layout';
import Seo from 'components/seo';

const Page: NextPageWithLayout = () => {
  return (
    <>
      {/* <Seo templateTitle='Home' /> */}
      <Seo />
      <CustomerTable />
    </>
  );
};

Page.getLayout = (page) => <Layout>{page}</Layout>;

export default Page;
