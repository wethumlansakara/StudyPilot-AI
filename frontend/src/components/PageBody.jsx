function PageBody({ children, width = "max-w-6xl" }) {
  return <main className={`mx-auto px-4 pb-12 pt-6 sm:pt-8 sm:px-8 ${width}`}>{children}</main>;
}

export default PageBody;
