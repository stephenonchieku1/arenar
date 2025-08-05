import React from "react";

const Footer: React.FC = () => {
  return (
    <footer className="relative bg-blueGray-200 pt-8 pb-6">
      <div
        className="bottom-auto top-0 left-0 right-0 w-full absolute pointer-events-none overflow-hidden -mt-20 h-20"
        style={{ transform: "translateZ(0)" }}
      >
        <svg
          className="absolute bottom-0 overflow-hidden"
          xmlns="http://www.w3.org/2000/svg"
          preserveAspectRatio="none"
          version="1.1"
          viewBox="0 0 2560 100"
        >
          <polygon
            className="text-blueGray-200 fill-current"
            points="2560 0 2560 100 0 100"
          ></polygon>
        </svg>
      </div>

      <div className="container mx-auto px-4">
        <div className="flex flex-wrap text-center lg:text-left">
          {/* Left Column */}
          <div className="w-full lg:w-6/12 px-4">
            <h4 className="text-3xl font-semibold">Let's keep in touch!</h4>
            <h5 className="text-lg mt-0 mb-2 text-blueGray-600">
              Find us on any of these platforms, we respond 1-2 business days.
            </h5>

            <div className="mt-6 lg:mb-0 mb-6">
              {["twitter", "facebook-square", "dribbble", "github"].map((icon) => (
                <button
                  key={icon}
                  className="bg-white text-blueGray-800 shadow-lg font-normal h-10 w-10 flex items-center justify-center rounded-full outline-none focus:outline-none mr-2"
                  type="button"
                >
                  <i className={`fab fa-${icon}`}></i>
                </button>
              ))}
            </div>
          </div>

          {/* Right Column */}
          <div className="w-full lg:w-6/12 px-4">
            <div className="flex flex-wrap items-top mb-6">
              {/* Useful Links */}
              <div className="w-full lg:w-4/12 px-4 ml-auto">
                <span className="block uppercase text-blueGray-500 text-sm font-semibold mb-2">
                  Useful Links
                </span>
                <ul className="list-unstyled">
                  {[
                    ["About Us", "https://www.creative-tim.com/presentation?ref=nnjs-footer"],
                    ["Blog", "https://blog.creative-tim.com?ref=nnjs-footer"],
                    ["Github", "https://www.github.com/creativetimofficial?ref=nnjs-footer"],
                    ["Free Products", "https://www.creative-tim.com/bootstrap-themes/free?ref=nnjs-footer"],
                  ].map(([label, href]) => (
                    <li key={label}>
                      <a
                        href={href}
                        className="text-blueGray-600 hover:text-blueGray-800 font-semibold block pb-2 text-sm"
                      >
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Other Resources */}
              <div className="w-full lg:w-4/12 px-4">
                <span className="block uppercase text-blueGray-500 text-sm font-semibold mb-2">
                  Other Resources
                </span>
                <ul className="list-unstyled">
                  {[
                    ["MIT License", "https://github.com/creativetimofficial/notus-nextjs/blob/main/LICENSE.md?ref=nnjs-footer"],
                    ["Terms & Conditions", "https://creative-tim.com/terms?ref=nnjs-footer"],
                    ["Privacy Policy", "https://creative-tim.com/privacy?ref=nnjs-footer"],
                    ["Contact Us", "https://creative-tim.com/contact-us?ref=nnjs-footer"],
                  ].map(([label, href]) => (
                    <li key={label}>
                      <a
                        href={href}
                        className="text-blueGray-600 hover:text-blueGray-800 font-semibold block pb-2 text-sm"
                      >
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Footer bottom */}
        <hr className="my-6 border-blueGray-300" />
        <div className="flex flex-wrap items-center md:justify-between justify-center">
          <div className="w-full md:w-4/12 px-4 mx-auto text-center">
            <div className="text-sm text-blueGray-500 font-semibold py-1">
              Copyright © {new Date().getFullYear()} Notus NextJS by{" "}
              <a
                href="https://www.creative-tim.com?ref=nnjs-footer"
                className="text-blueGray-500 hover:text-blueGray-800"
              >
                Creative Tim
              </a>
              .
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
