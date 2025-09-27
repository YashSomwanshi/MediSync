import { Heart, Mail, Phone, MapPin } from "lucide-react";
import { useNavigate } from "react-router-dom";

export const Footer = () => {
  const currentYear = new Date().getFullYear();
  const navigate = useNavigate();

  const handleNavigation = (href: string, isAnchor: boolean = false) => {
    if (isAnchor) {
      // For anchor links, scroll to section
      const element = document.querySelector(href);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
      }
    } else {
      // For page navigation
      navigate(href);
    }
  };

  const footerLinks = {
    product: [
      { name: "Features", href: "#features", isAnchor: true },
      { name: "Pricing", href: "#pricing", isAnchor: true },
      { name: "Security", href: "#security", isAnchor: true },
      { name: "API", href: "#api", isAnchor: true },
    ],
    company: [
      { name: "About Us", href: "#about", isAnchor: true },
      { name: "Careers", href: "#careers", isAnchor: true },
      { name: "Press", href: "#press", isAnchor: true },
      { name: "Blog", href: "#blog", isAnchor: true },
    ],
    support: [
      { name: "Help Center", href: "#help", isAnchor: true },
      { name: "Contact Us", href: "#contact", isAnchor: true },
      { name: "Status", href: "#status", isAnchor: true },
      { name: "Community", href: "#community", isAnchor: true },
    ],
    legal: [
      { name: "Privacy Policy", href: "#privacy", isAnchor: true },
      { name: "Terms of Service", href: "#terms", isAnchor: true },
      { name: "Cookie Policy", href: "#cookies", isAnchor: true },
      { name: "GDPR", href: "#gdpr", isAnchor: true },
    ],
  };

  return (
    <footer className="bg-gray-900 text-white">
      <div className="container mx-auto px-6 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
          {/* Company Info */}
          <div className="lg:col-span-2">
            <div className="flex items-center space-x-2 mb-4">
              <div className="w-8 h-8 bg-gradient-primary rounded-lg flex items-center justify-center">
                <Heart className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold">MediSync</span>
            </div>
            <p className="text-gray-300 mb-6 max-w-md">
              Empowering patients, caregivers, and healthcare providers with 
              intelligent medication management and seamless communication.
            </p>
            <div className="space-y-3">
              <div className="flex items-center space-x-3 text-gray-300">
                <Mail className="w-4 h-4" />
                <span>support@medisync.com</span>
              </div>
              <div className="flex items-center space-x-3 text-gray-300">
                <Phone className="w-4 h-4" />
                <span>+1 (555) 123-4567</span>
              </div>
              <div className="flex items-center space-x-3 text-gray-300">
                <MapPin className="w-4 h-4" />
                <span>San Francisco, CA</span>
              </div>
            </div>
          </div>

          {/* Product Links */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Product</h3>
            <ul className="space-y-3">
              {footerLinks.product.map((link) => (
                <li key={link.name}>
                  <button
                    onClick={() => handleNavigation(link.href, link.isAnchor)}
                    className="text-gray-300 hover:text-white transition-colors duration-200 text-left"
                  >
                    {link.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Company Links */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Company</h3>
            <ul className="space-y-3">
              {footerLinks.company.map((link) => (
                <li key={link.name}>
                  <button
                    onClick={() => handleNavigation(link.href, link.isAnchor)}
                    className="text-gray-300 hover:text-white transition-colors duration-200 text-left"
                  >
                    {link.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Support & Legal */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Support</h3>
            <ul className="space-y-3 mb-6">
              {footerLinks.support.map((link) => (
                <li key={link.name}>
                  <button
                    onClick={() => handleNavigation(link.href, link.isAnchor)}
                    className="text-gray-300 hover:text-white transition-colors duration-200 text-left"
                  >
                    {link.name}
                  </button>
                </li>
              ))}
            </ul>
            <h3 className="text-lg font-semibold mb-4">Legal</h3>
            <ul className="space-y-3">
              {footerLinks.legal.map((link) => (
                <li key={link.name}>
                  <button
                    onClick={() => handleNavigation(link.href, link.isAnchor)}
                    className="text-gray-300 hover:text-white transition-colors duration-200 text-left"
                  >
                    {link.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="border-t border-gray-800 mt-12 pt-8">
          <div className="flex flex-col md:flex-row justify-between items-center">
            <p className="text-gray-400 text-sm">
              © {currentYear} MediSync. All rights reserved.
            </p>
            <div className="flex items-center space-x-6 mt-4 md:mt-0">
              <button
                onClick={() => handleNavigation("#privacy", true)}
                className="text-gray-400 hover:text-white text-sm transition-colors duration-200"
              >
                Privacy Policy
              </button>
              <button
                onClick={() => handleNavigation("#terms", true)}
                className="text-gray-400 hover:text-white text-sm transition-colors duration-200"
              >
                Terms of Service
              </button>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};
