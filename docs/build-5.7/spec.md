# Kiểm đóng góp 20/12

Anh giao kiểm issue #36 và PR #37, nhận PR nếu ổn; giữ tên tác giả và phần bổ sung là commit riêng.

- AC-C37-01: Hủy lượt đang chạy/đang chờ giải phóng đúng reservation; thử lại không chiếm hội thoại của lượt mới; khởi động sửa reservation của job đã xong/mất nhưng giữ lượt chưa kết thúc và needs_review.
- AC-C37-02: Parser đọc đúng panel tiếng Trung samniu đưa: tuần 100%, reset 12/23, bổ sung 1% dùng / 59 亿 token còn, không hết hạn; quota không chặn khi phần bổ sung chưa đọc được, không ghi đè provider limit.
- AC-C37-03: Chat tiếp hội thoại không trả tệp từ lượt cũ; vẫn nhận tệp tạo mới hoặc sửa thật trong lượt hiện tại.
- AC-C37-04: Hướng dẫn Mac không hướng dẫn merge bundle cũ đang chạy; chỉ dẫn checksum và đường dẫn cài cá nhân đúng. Phản hồi công khai phân biệt kết quả samniu báo với kiểm độc lập; mời tunnel bằng PR riêng có CI macOS.
- AC-C37-05: PR được nhận giữ tên samniu sau kiểm trước/sau, regression đạt và source public đồng bộ; bản cài công khai không bị thay cùng phiên bản. Release installer mới nằm ngoài đợt review này.
